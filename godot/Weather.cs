using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

public sealed record WeatherState(
    double? Read, double? Temp, double Wind, double? WindFrom, double Today, double Cloud,
    bool Snow, bool Rain, bool Fog, string Summary, double Trend, double? Mean,
    IReadOnlyList<double> Temps, IReadOnlyList<double> Precip, IReadOnlyList<double> Winds,
    double Rate, double Wet, string Status)
{
    // Unix seconds at the end of the latest completed wet hour, including yesterday.
    public double? LastRain { get; init; }
}

public sealed class Weather
{
    private const string Endpoint =
        "https://api.open-meteo.com/v1/forecast?latitude=42.335&longitude=-73.318" +
        "&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code,precipitation" +
        "&hourly=rain,showers&past_hours=25&forecast_hours=1" +
        "&daily=temperature_2m_mean,precipitation_sum,wind_speed_10m_max&past_days=7&forecast_days=1" +
        "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York&timeformat=unixtime";
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false });
    private static readonly WeatherState Offline = new(null, null, 0, null, 0, 0.52,
        false, false, false, "Checking weather", 0, null, [], [], [], 0, 0, "Offline");

    private sealed record Observation(WeatherState? Last, bool Failed, bool FromDisk = false);
    private readonly string cachePath;
    private readonly HttpClient client;
    private volatile Observation observation;
    private int fetching;

    public Weather(string cachePath) : this(cachePath, Client) { }

    internal Weather(string cachePath, HttpClient client)
    {
        this.cachePath = cachePath;
        this.client = client;
        try
        {
            observation = new(Decode(File.ReadAllText(cachePath)), false, FromDisk: true);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
        {
            observation = new(null, false);
        }
    }

    public WeatherState At(DateTimeOffset now)
    {
        var (last, failed, fromDisk) = observation;
        if (last?.Read is double read)
        {
            double age = Math.Max(0, Math.Floor((now.ToUnixTimeMilliseconds() - read) / 60000));
            if (age < 1440)
                return last with { Status = fromDisk || failed || age > 40
                    ? FormattableString.Invariant($"Cached · {age}m ago") : "Live" };
        }
        return failed ? Offline with { Summary = "Weather unavailable" } : Offline;
    }

    public async Task RefreshAsync()
    {
        if (Interlocked.Exchange(ref fetching, 1) != 0) return;
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromMilliseconds(9500));
            string json = await client.GetStringAsync(Endpoint, timeout.Token).ConfigureAwait(false);
            observation = new(Decode(json), false);
            await StoreAsync(json).ConfigureAwait(false);
        }
        catch (Exception error) when (error is HttpRequestException or OperationCanceledException or IOException or JsonException)
        {
            observation = observation with { Failed = true };
        }
        finally
        {
            Volatile.Write(ref fetching, 0);
        }
    }

    private async Task StoreAsync(string json)
    {
        string temporary = cachePath + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            var directory = Path.GetDirectoryName(cachePath);
            if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
            await File.WriteAllTextAsync(temporary, json).ConfigureAwait(false);
            File.Move(temporary, cachePath, overwrite: true);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            try { File.Delete(temporary); }
            catch (Exception cleanupError) when (cleanupError is IOException or UnauthorizedAccessException) { }
        }
    }

    public static WeatherState Decode(string json)
    {
        using var document = JsonDocument.Parse(json);
        var root = document.RootElement;
        var current = Field(root, "current");
        var daily = Field(root, "daily");
        var temps = FirstWeek(daily, "temperature_2m_mean");
        var precip = FirstWeek(daily, "precipitation_sum");
        var winds = ArrayField(daily, "wind_speed_10m_max").Take(7).Select(value => Number(value) ?? 0).ToArray();
        double observed = RequiredNumber(Field(current, "time"));
        double temperature = RequiredNumber(Field(current, "temperature_2m"));
        double wind = RequiredNumber(Field(current, "wind_speed_10m"));
        double cloud = RequiredNumber(Field(current, "cloud_cover"));
        double code = RequiredNumber(Field(current, "weather_code"));
        double currentPrecip = RequiredNumber(Field(current, "precipitation"));
        double? midnight = Number(ArrayField(daily, "time").ElementAtOrDefault(7));
        var hourly = Field(root, "hourly");
        var hours = ArrayField(hourly, "time");
        var hourlyRain = ArrayField(hourly, "rain");
        var hourlyShowers = ArrayField(hourly, "showers");
        double today = 0;
        double? lastRain = null;
        bool currentHourIncluded = false;
        for (int i = 0; i < hours.Length; i++)
        {
            double end = RequiredNumber(hours[i]);
            currentHourIncluded |= observed == end;
            if (end > observed) continue;
            double amount = OptionalPrecip(hourlyRain, i) + OptionalPrecip(hourlyShowers, i);
            if (amount > 0) lastRain = end;
            if (end > midnight) today += amount;
        }

        bool snow = code is (>= 71 and <= 77) or 85 or 86;
        bool rain = !snow && (code >= 51 || currentPrecip > 0);
        bool fog = code is 45 or 48;
        string summary = snow ? "Snow" : rain ? "Rain" : fog ? "Fog" :
            cloud > 80 ? "Overcast" : cloud > 25 ? "Partly cloudy" : "Clear";
        double trend = Round((temps[4] + temps[5] + temps[6] - temps[0] - temps[1] - temps[2]) / 3);
        double read = observed * 1000;
        double mean = temps.Average(), wet = precip.Sum();
        if (!double.IsFinite(read) || !double.IsFinite(today) || !double.IsFinite(mean) ||
            !double.IsFinite(wet) || !double.IsFinite(trend))
            throw new JsonException("Invalid weather totals.");
        return new(read, Round(temperature), Round(wind), Number(Field(current, "wind_direction_10m")),
            today, Math.Clamp(cloud / 100, 0, 1), snow, rain, fog, summary, trend, mean,
            Array.AsReadOnly(temps), Array.AsReadOnly(precip), Array.AsReadOnly(winds),
            snow || currentHourIncluded ? 0 : currentPrecip, wet, "Live") { LastRain = lastRain };
    }

    private static double[] FirstWeek(JsonElement daily, string name)
    {
        var values = ArrayField(daily, name).Take(7).Select(RequiredNumber).ToArray();
        return values.Length == 7 ? values : throw new JsonException("Missing seven days of weather observations.");
    }

    private static double OptionalPrecip(JsonElement[] values, int index) =>
        index >= values.Length || values[index].ValueKind == JsonValueKind.Null ? 0 : RequiredNumber(values[index]);

    private static double Round(double value)
    {
        double floor = Math.Floor(value);
        return value - floor >= 0.5 ? floor + 1 : floor;
    }

    private static JsonElement Field(JsonElement parent, string name) =>
        parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out var value) ? value : default;

    private static JsonElement[] ArrayField(JsonElement parent, string name)
    {
        var field = Field(parent, name);
        return field.ValueKind switch
        {
            JsonValueKind.Undefined or JsonValueKind.Null => [],
            JsonValueKind.Array => field.EnumerateArray().ToArray(),
            _ => throw new JsonException($"Invalid weather series {name}.")
        };
    }

    private static double? Number(JsonElement element) =>
        element.ValueKind == JsonValueKind.Number && element.TryGetDouble(out var number) && double.IsFinite(number)
            ? number : null;

    private static double RequiredNumber(JsonElement value) =>
        Number(value) ?? throw new JsonException("Missing weather observation.");
}
