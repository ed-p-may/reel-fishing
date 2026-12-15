using System;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

internal static class SkyChecks
{
    private const double Degrees = 180 / Math.PI;
    // The weather fixture uses these seven completed days. The eighth entry is today.
    private const string Rain = """
        {
          "daily": {
            "temperature_2m_mean": [40, 43, 40, 39, 32, 34, 33, 99],
            "precipitation_sum": [0, 0.2, 0, 0, 0, 0, 0, 5],
            "wind_speed_10m_max": [10, null, 10, 10, 10, 10, 10, 99]
          },
          "current": {
            "temperature_2m": 42, "wind_speed_10m": 9,
            "weather_code": 63, "cloud_cover": 98, "precipitation": 0.15, "time": 20000
          }
        }
        """;

    public static async Task Run()
    {
        CheckAstronomy();
        CheckEasternTime();
        CheckWeather();
        await CheckWeatherCache();
        Console.WriteLine("JPL sun and moon, grid and sidereal direction, Eastern DST, weather trends, midnight and offline cache checks passed.");
    }

    private static void CheckAstronomy()
    {
        // Airless Horizons, targets 10 and 301, coord@399,
        // geodetic -73.318,42.335,0.27797, UTC, quantities 4,10,13.
        foreach (var (time, azimuth, elevation, diameter) in new[]
        {
            ("06-21T09:20", 57.1083, -0.3150, 1887.89),
            ("06-21T17:00", 183.4426, 71.0747, 1887.93),
            ("06-21T23:30", 293.1348, 9.5094, 1887.84),
            ("12-21T17:00", 182.1521, 24.1957, 1950.20)
        })
        {
            var instant = Instant(time);
            var sun = Solar.At(instant).Sun;
            Near(sun.Azimuth * Degrees, azimuth, 0.01, time + " sun azimuth");
            Near(sun.Geometric * Degrees, elevation, 0.01, time + " sun elevation");
            Near(sun.Radius * Degrees * 7200, diameter, 1, time + " sun diameter");
            var phaseOne = Solar.Position(instant);
            Near(phaseOne.Azimuth, azimuth, 0.01, time + " Phase 01 azimuth");
            Near(phaseOne.Elevation, elevation, 0.01, time + " Phase 01 elevation");
        }
        var sunrise = Solar.At(Instant("06-21T09:20")).Sun;
        Check(sunrise.Direction is { Y: > 0, X: > 0, Z: < 0 }, "Sunrise grid quadrant");
        Near(Math.Atan2(sunrise.Direction.X, -sunrise.Direction.Z) * Degrees, 58.33, 0.01, "Sunrise grid bearing");
        Near(sunrise.Altitude * Degrees, 0.22, 0.03, "Refracted sunrise");

        foreach (var (time, azimuth, elevation, percent, diameter) in new[]
        {
            ("03-08T07:00", 157.3776, 23.1147, 77.5796, 1798.12),
            ("06-21T17:00", 93.8616, 1.4869, 48.7816, 1851.63),
            ("09-23T02:00", 178.9914, 29.9198, 86.2479, 1828.67),
            ("12-01T10:00", 155.5021, 50.6196, 48.0368, 1918.53),
            ("12-09T01:00", 269.6355, -43.3102, 0.1933, 1752.24),
            ("12-13T22:00", 203.6288, 26.4777, 19.5669, 1789.28),
            ("12-23T21:00", 53.4200, 0.7878, 99.8883, 2009.04),
            ("12-24T05:00", 177.9512, 74.5034, 99.8740, 2044.74),
            ("12-24T12:00", 296.1445, 9.9511, 99.7085, 2016.00)
        })
        {
            var sky = Solar.At(Instant(time));
            var moon = sky.Moon;
            Near(moon.Azimuth * Degrees, azimuth, 0.01, time + " moon azimuth");
            Near(moon.Geometric * Degrees, elevation, 0.01, time + " moon elevation");
            Near(moon.Radius * Degrees * 7200, diameter, 1, time + " moon diameter");
            Near(sky.MoonFraction * 100, percent, 0.01, time + " illuminated lunar percent");
            Near((1 - moon.Direction.Dot(sky.MoonLight)) / 2, sky.MoonFraction, 1e-9, time + " refracted lunar phase");
        }

        var waxing = Solar.At(Instant("12-17T00:00"));
        var waning = Solar.At(Instant("12-01T10:00"));
        var full = Solar.At(Instant("12-24T05:00"));
        Check(Right(waxing) > 0 && Right(waning) < 0, "Waxing and waning bright limb");
        Check(full.MoonStrength > waxing.MoonStrength &&
              Solar.At(Instant("06-21T09:20")).MoonStrength == 0, "Moonlight above the horizon");
        Near(full.MoonStrength, 0.979190049058257, 1e-7, "Browser full moon strength");
        // First column of the browser's Three.js sidereal rotation, 2026-06-21T17:00Z.
        var summer = Solar.At(Instant("06-21T17:00"));
        var axis = new SkyVector(1, 0, 0).Rotate(summer.StarPole, summer.Sidereal);
        Near(axis.X, -0.02746907019290816, 1e-7, "Sidereal matrix xx");
        Near(axis.Y, -0.7278635979182457, 1e-7, "Sidereal matrix yx");
        Near(axis.Z, -0.6851715354626486, 1e-7, "Sidereal matrix zx");
    }

    private static void CheckEasternTime()
    {
        var previous = Environment.GetEnvironmentVariable("TZ");
        try
        {
            Environment.SetEnvironmentVariable("TZ", "America/Los_Angeles");
            TimeZoneInfo.ClearCachedData();
            Check(TimeZoneInfo.Local.GetUtcOffset(Instant("07-01T14:30")).TotalHours == -7, "Test uses Pacific system time");
            Check(Solar.Clock(Instant("07-01T14:30")) == "10:30 AM" &&
                  Solar.Clock(Instant("12-12T15:30")) == "10:30 AM", "Eastern time on Pacific system");
            Check(Solar.At(Instant("12-12T15:30")).Sun.Altitude is > 0.28 and < 0.48 &&
                  Solar.At(Instant("12-12T23:30")).Sun.Altitude < 0, "Low winter sun");
            Check(Solar.LakeTime(Instant("01-01T04:59")).Date == new DateTime(2025, 12, 31) &&
                  Solar.LakeTime(Instant("01-01T05:00")).Date == new DateTime(2026, 1, 1), "Eastern date crosses midnight");
            CheckTransition("03-08T07:00", "1:59 AM", "3:00 AM");
            CheckTransition("11-01T06:00", "1:59 AM", "1:00 AM");
        }
        finally
        {
            Environment.SetEnvironmentVariable("TZ", previous);
            TimeZoneInfo.ClearCachedData();
        }
    }

    private static void CheckTransition(string utc, string previousHour, string nextHour)
    {
        var after = Instant(utc);
        var before = after.AddSeconds(-1);
        Check(Solar.Clock(before) == previousHour && Solar.Clock(after) == nextHour, utc + " Eastern DST");
        var a = Solar.At(before);
        var b = Solar.At(after);
        Check(Angle(a.Sun.Direction, b.Sun.Direction) is > 0.003 and < 0.005, utc + " continuous sun");
        Check(Angle(a.Moon.Direction, b.Moon.Direction) is > 0.003 and < 0.005, utc + " continuous moon");
    }

    private static void CheckWeather()
    {
        var rain = Weather.Decode(Rain);
        Check(rain is { Read: 20000000, Temp: 42, Wind: 9, WindFrom: null, Trend: -8, Wet: 0.2, Rain: true,
                        Snow: false, Fog: false, Cloud: 0.98, Today: 0, Rate: 0.15, Summary: "Rain" },
            "Browser rain decoding, seven complete days and old cache compatibility");
        Near(rain.Mean ?? double.NaN, 261d / 7, 1e-12, "Weather mean");
        Check(rain.Temps.Count == 7 && rain.Precip.Count == 7 && rain.Winds.Count == 7 && rain.Winds[1] == 0,
            "Truncated series and missing optional wind");
        Reject(Rain.Replace("[0, 0.2, 0,", "[0, 0.2, null,"));
        Reject(Rain.Replace("[0, 0.2, 0, 0, 0, 0, 0, 5]", "[0, 0.2, 0, 0, 0, 0]"));
        Reject(Rain.Replace("\"time\": 20000", "\"time\": 1e309"));
        Reject("[]");
        Reject("}");
        var snow = Weather.Decode(Rain.Replace("\"weather_code\": 63", "\"weather_code\": 85"));
        Check(snow is { Snow: true, Rain: false, Rate: 0, Summary: "Snow" }, "Snow classification");
        string dry = Rain.Replace("\"precipitation\": 0.15", "\"precipitation\": 0")
            .Replace("\"weather_code\": 63", "\"weather_code\": 0");
        Check(Weather.Decode(dry).Summary == "Overcast", "Overcast classification");
        Check(Weather.Decode(dry.Replace("98", "80")).Summary == "Partly cloudy", "Partly cloudy threshold");
        Check(Weather.Decode(dry.Replace("98", "25")).Summary == "Clear", "Clear threshold");
        Check(Weather.Decode(dry.Replace("\"weather_code\": 0", "\"weather_code\": 45")).Fog, "Fog classification");
        Check(Weather.Decode(dry.Replace("98", "-10")).Cloud == 0 &&
              Weather.Decode(dry.Replace("98", "120")).Cloud == 1, "Cloud clamping");
        Check(Weather.Decode(dry.Replace("\"temperature_2m\": 42", "\"temperature_2m\": -2.5")).Temp == -2,
            "Browser rounding on negative ties");

        // The day-start timestamp is local midnight in Open-Meteo's forecast.
        // Spring local midnight is 05Z; fall local midnight is 04Z and both 1 AM hours count.
        foreach (var midnight in new[] { 1772946000L, 1793505600L })
        {
            var local = Solar.LakeTime(DateTimeOffset.FromUnixTimeSeconds(midnight));
            Check(local.Hour == 0, "Weather fixture is local midnight");
            var daily = Rain.Replace("\"daily\": {", $"\"daily\": {{ \"time\": [0,0,0,0,0,0,0,{midnight}],");
            var series = daily.Replace("\"daily\":", $$"""
                "hourly": {
                  "time": [{{midnight - 3600}},{{midnight}},{{midnight + 3600}},{{midnight + 7200}},{{midnight + 10800}}],
                  "rain": [0.9, 0.9, 0.2, null, 0.9],
                  "showers": [0.9, 0.9, 0.05, 0.1, 0.9]
                }, "daily":
                """);
            var betweenHours = Weather.Decode(series.Replace("20000", (midnight + 7290).ToString(CultureInfo.InvariantCulture)));
            Near(betweenHours.Today, 0.35, 1e-12, "Weather sum after midnight through observed hour");
            Check(betweenHours.LastRain == midnight + 7200, "Exclude future rain and retain latest completed shower");
            Check(betweenHours.Rate == 0.15, "Current rate remains between hourly reports");
            var atHour = Weather.Decode(series.Replace("20000", (midnight + 7200).ToString(CultureInfo.InvariantCulture)));
            Check(atHour.Rate == 0, "No double count when current instant matches hourly report");
            var atMidnight = Weather.Decode(series.Replace("20000", midnight.ToString(CultureInfo.InvariantCulture)));
            Check(atMidnight.Today == 0 && atMidnight.Rate == 0, "Rain ending at midnight belongs to previous day");
        }
    }

    private static async Task CheckWeatherCache()
    {
        var directory = Directory.CreateTempSubdirectory("reel-weather-");
        try
        {
            string path = Path.Combine(directory.FullName, "weather.json");
            var now = DateTimeOffset.FromUnixTimeSeconds(20000);
            using var handler = new ForecastHandler();
            using var client = new HttpClient(handler);
            var weather = new Weather(path, client);
            Check(weather.At(now) is { Status: "Offline", Summary: "Checking weather", Cloud: 0.52 }, "Cold offline fallback");
            var refresh = weather.RefreshAsync();
            await weather.RefreshAsync();
            Check(handler.Count == 1, "Overlapping weather refresh is skipped");
            var request = handler.Endpoint ?? throw new InvalidDataException("Missing forecast request.");
            Check(request.GetLeftPart(UriPartial.Path) == "https://api.open-meteo.com/v1/forecast" &&
                  request.Query.Contains("latitude=42.335&longitude=-73.318&current=", StringComparison.Ordinal) &&
                  request.Query.Contains("timezone=America%2FNew_York&timeformat=unixtime", StringComparison.Ordinal),
                "Stockbridge forecast endpoint");
            handler.FirstResponse.SetResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(Rain) });
            await refresh;
            Check(weather.At(now) is { Status: "Live", Rain: true } && File.ReadAllText(path) == Rain, "Validated weather stored");
            Check(weather.At(now.AddMinutes(-1)).Status == "Live", "Future cache age clamps to zero");
            Check(weather.At(now.AddMinutes(41).AddMilliseconds(-1)).Status == "Live", "Cache is live through minute 40");
            Check(weather.At(now.AddMinutes(41)).Status == "Cached · 41m ago", "Aged cache labeled");
            Check(weather.At(now.AddDays(1).AddMilliseconds(-1)).Status == "Cached · 1439m ago", "Cache valid for 24 hours");
            Check(weather.At(now.AddDays(1)) is { Status: "Offline", Rain: false, Temp: null }, "Cache expires at 24 hours");

            var restarted = new Weather(path, client);
            Check(restarted.At(now) is { Status: "Cached · 0m ago", Rain: true }, "Show persisted cache age until refresh");
            await restarted.RefreshAsync();
            Check(restarted.At(now) is { Status: "Cached · 0m ago", Rain: true }, "Malformed forecast retains cache");
            Check(File.ReadAllText(path) == Rain, "Malformed forecast leaves cache file intact");
            await restarted.RefreshAsync();
            Check(restarted.At(now.AddMinutes(15)) is { Status: "Cached · 15m ago", Rain: true }, "Disconnected refresh retains cache");
            Check(restarted.At(now.AddDays(1)) is { Status: "Offline", Summary: "Weather unavailable", Rain: false }, "Offline cache expires");
            File.WriteAllText(path, "{");
            var broken = new Weather(path, client);
            Check(broken.At(now) is { Status: "Offline", Summary: "Checking weather" }, "Malformed persisted cache ignored");
            await broken.RefreshAsync();
            Check(broken.At(now) is { Status: "Offline", Summary: "Weather unavailable" }, "Cold offline failure is usable");
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    private sealed class ForecastHandler : HttpMessageHandler
    {
        public int Count { get; private set; }
        public Uri? Endpoint { get; private set; }
        public TaskCompletionSource<HttpResponseMessage> FirstResponse { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Endpoint = request.RequestUri;
            return ++Count switch
            {
                1 => FirstResponse.Task.WaitAsync(cancellationToken),
                2 => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{}") }),
                _ => Task.FromException<HttpResponseMessage>(new HttpRequestException("Offline fixture"))
            };
        }
    }

    private static DateTimeOffset Instant(string utc) =>
        DateTimeOffset.Parse("2026-" + utc + ":00Z", CultureInfo.InvariantCulture);

    private static double Angle(SkyVector a, SkyVector b) => Math.Acos(Math.Clamp(a.Dot(b), -1, 1)) * Degrees;

    private static double Right(SkyState sky) => sky.Moon.Direction.X * sky.MoonLight.Z - sky.Moon.Direction.Z * sky.MoonLight.X;

    private static void Reject(string json)
    {
        try { Weather.Decode(json); }
        catch (JsonException) { return; }
        throw new InvalidDataException("Malformed weather was accepted.");
    }

    private static void Near(double value, double expected, double tolerance, string reason) =>
        Check(Math.Abs(value - expected) < tolerance, $"{reason}: {value} expected near {expected}.");

    private static void Check(bool condition, string reason)
    {
        if (!condition) throw new InvalidDataException(reason);
    }
}
