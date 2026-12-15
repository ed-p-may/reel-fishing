using System;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

public sealed record CatchRecord(string Name, double Length, string? Lure = null,
    string? Action = null, double? Depth = null, string? Date = null, int? Pattern = null)
{
    public static readonly string[] Species = ["Rainbow trout", "Yellow perch", "Chain pickerel",
        "Largemouth bass", "Black crappie", "Bluegill"];
    [JsonIgnore] public int Id => Array.IndexOf(Species, Name);
    [JsonIgnore] public DateTime? LakeDate => DateTime.TryParseExact(Date?.Replace('\u202f', ' ').Replace('\u00a0', ' '),
        ["M/d/yyyy · h:mm tt", "M/d/yy · h:mm tt"], CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out var date) ? date : null;
    [JsonIgnore] public bool Valid => Id >= 0 && Length is > 0 and <= 100 &&
        (Depth == null || Depth is >= 0 and <= 200) && Pattern is null or >= 0 and < 4;
}

public sealed record BrowserLog(string Source, int Count, JsonElement[] Catches);
public sealed record ImportPreview(string Source, int Total, List<int> Invalid,
    List<int> Overlap, List<(int Row, CatchRecord Fish)> Added, List<CatchRecord> Snapshot);

public sealed class CatchBook
{
    private sealed record Save(int Version, List<CatchRecord> Catches, Dictionary<string, List<CatchRecord>> Sources);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) {
        WriteIndented = true, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        NumberHandling = JsonNumberHandling.Strict
    };
    private readonly string path;
    private Save data = new(1, [], new());
    private string? original;
    public IReadOnlyList<CatchRecord> Records => data.Catches;
    public string? Error { get; private set; }

    public CatchBook(string path)
    {
        this.path = path;
        try
        {
            if (!File.Exists(path)) return;
            original = File.ReadAllText(path);
            var saved = JsonSerializer.Deserialize<Save>(original, Json);
            if (saved is not { Version: 1, Catches: not null, Sources: not null } ||
                saved.Catches.Any(c => c is not { Valid: true }) ||
                saved.Sources.Values.Any(rows => rows == null || rows.Any(c => c is not { Valid: true })))
                throw new InvalidDataException("Unknown version or invalid catch history.");
            data = saved;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or InvalidDataException)
        {
            Error = "Could not open catch log. Original preserved. " + e.Message;
        }
    }

    public bool Land(CatchRecord fish)
    {
        if (!fish.Valid) throw new ArgumentException("Invalid catch");
        // The transition to Caught occurs once. Keep an unsaved catch visible this session.
        data.Catches.Insert(0, fish);
        return Write(data);
    }

    private bool Write(Save next)
    {
        if (Error != null) return false;
        string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
            using var guard = new FileStream(path + ".lock", FileMode.OpenOrCreate, FileAccess.Write, FileShare.None);
            if ((File.Exists(path) ? File.ReadAllText(path) : null) != original)
                throw new IOException("Catch history changed in another window.");
            string text = JsonSerializer.Serialize(next, Json);
            using (var file = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
            {
                file.Write(System.Text.Encoding.UTF8.GetBytes(text));
                file.Flush(true);
            }
            if (original == null) File.Move(temp, path);
            else File.Replace(temp, path, path + ".bak");
            original = text;
            data = next;
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            Error = "Could not save catch log. " + e.Message;
            return false;
        }
        finally
        {
            try { File.Delete(temp); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }
    }

    // Browser logs grow by prepending rows. Compare by position, preserving
    // identical catches within a single outing. Never match on date alone.
    public ImportPreview Preview(string text)
    {
        if (Error != null) throw new InvalidDataException(Error);
        var file = JsonSerializer.Deserialize<BrowserLog>(text, Json);
        if (file?.Catches == null || string.IsNullOrWhiteSpace(file.Source) || file.Count != file.Catches.Length)
            throw new InvalidDataException("Missing source or mismatched export count.");
        var valid = new List<(int Row, CatchRecord Fish)>();
        var invalid = new List<int>();
        int row = 0;
        foreach (var item in file.Catches)
        {
            row++;
            try
            {
                var fish = item.Deserialize<CatchRecord>(Json);
                if (fish is { Valid: true }) { valid.Add((row, fish)); continue; }
            }
            catch (JsonException) { }
            invalid.Add(row);
        }
        var snapshot = valid.Select(v => v.Fish).ToList();
        if (data.Sources.TryGetValue(file.Source, out var prior))
        {
            if (prior.TakeLast(snapshot.Count).SequenceEqual(snapshot)) valid.Clear();
            else if (snapshot.TakeLast(prior.Count).SequenceEqual(prior)) valid.RemoveRange(valid.Count - prior.Count, prior.Count);
            else throw new InvalidDataException("This source was edited. Reconcile its original export before merging.");
        }
        var other = data.Sources.Where(k => k.Key != file.Source).SelectMany(k => k.Value).ToHashSet();
        var overlap = valid.Where(v => other.Contains(v.Fish)).Select(v => v.Row).ToList();
        return new(file.Source, file.Count, invalid, overlap, valid, snapshot);
    }

    // Each source is already newest first. Merge by lake clock without
    // reformatting originals or changing the order within either history.
    // Legacy undated rows stay beside the next older dated row, or at the end.
    private static List<CatchRecord> Merge(List<CatchRecord> incoming, List<CatchRecord> existing)
    {
        static DateTime[] SortKeys(List<CatchRecord> rows)
        {
            var dates = new DateTime[rows.Count + 1];
            for (int i = rows.Count - 1; i >= 0; i--) dates[i] = rows[i].LakeDate ?? dates[i + 1];
            return dates;
        }
        var a = SortKeys(incoming);
        var b = SortKeys(existing);
        var result = new List<CatchRecord>(incoming.Count + existing.Count);
        int i = 0, j = 0;
        while (i < incoming.Count || j < existing.Count)
            result.Add(i < incoming.Count && a[i] >= b[j] ? incoming[i++] : existing[j++]);
        return result;
    }

    public int Import(ImportPreview preview, IReadOnlySet<int>? skip = null)
    {
        if (preview.Invalid.Count != 0) throw new InvalidDataException("Resolve unknown or malformed rows before importing.");
        if (preview.Overlap.Count != 0 && skip == null)
            throw new InvalidDataException("Review overlapping rows and explicitly choose which to skip.");
        if (skip != null && skip.Any(n => !preview.Overlap.Contains(n)))
            throw new InvalidDataException("Only flagged overlaps can be skipped.");
        if (preview.Added.Count == 0) return 0;
        var added = preview.Added.Where(v => skip?.Contains(v.Row) != true).Select(v => v.Fish).ToList();
        var sources = new Dictionary<string,List<CatchRecord>>(data.Sources) { [preview.Source] = preview.Snapshot };
        if (!Write(new(1, Merge(added, data.Catches), sources))) throw new IOException(Error);
        return added.Count;
    }
}
