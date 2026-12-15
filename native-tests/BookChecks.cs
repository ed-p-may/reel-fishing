using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

internal static class BookChecks
{
    public static int Migrate(string[] args)
    {
        if (args.Length is < 2 or > 4)
        {
            Console.Error.WriteLine("catches EXPORT.json NATIVE.json [--apply [--skip=2,4 | --keep-all]]");
            return 2;
        }
        try
        {
            if (Path.GetFullPath(args[0]) == Path.GetFullPath(args[1])) throw new InvalidDataException("Keep the original separate.");
            var book = new CatchBook(args[1]);
            var preview = book.Preview(File.ReadAllText(args[0]));
            Console.WriteLine($"{preview.Source} — {preview.Total} rows, {preview.Added.Count} candidates, {book.Records.Count} saved");
            if (preview.Added.Any(row => row.Fish.LakeDate == null) || book.Records.Any(row => row.LakeDate == null))
                Console.WriteLine("Check legacy dates. Undated rows precede the next older dated catch in their source or follow the dated history.");
            foreach (var row in preview.Invalid) Console.WriteLine($"Unrecognized row {row}. Keep the original and reconcile a copy.");
            foreach (var (row, fish) in preview.Added)
                Console.WriteLine($"{row} {(preview.Overlap.Contains(row) ? "OVERLAP" : "new")} {fish}");
            if (args.Length == 2) return preview.Invalid.Count == 0 ? 0 : 1;
            if (args[2] != "--apply") throw new InvalidDataException("Expected --apply.");
            HashSet<int>? skip = null;
            if (args.Length == 4)
            {
                if (args[3] == "--keep-all") skip = [];
                else if (args[3].StartsWith("--skip=")) skip = args[3][7..].Split(',').Select(int.Parse).ToHashSet();
                else throw new InvalidDataException("Expected --keep-all or --skip=ROW,ROW.");
            }
            Console.WriteLine($"Added {book.Import(preview, skip)}. Now {book.Records.Count} catches.");
            return 0;
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException or InvalidDataException or FormatException or OverflowException)
        {
            Console.Error.WriteLine(e.Message);
            return 1;
        }
    }

    public static void Run()
    {
        string dir = Directory.CreateTempSubdirectory("bowl-log-").FullName;
        string path = Path.Combine(dir, "catches.json");
        static string Export(string source, params object[] rows) =>
            JsonSerializer.Serialize(new { source, count = rows.Length, catches = rows });
        static void Check(bool ok) { if (!ok) throw new InvalidDataException("Catch migration regression"); }
        static void Reject(Action apply)
        {
            try { apply(); }
            catch (InvalidDataException) { return; }
            throw new InvalidDataException("Unsafe import accepted");
        }
        try
        {
            var book = new CatchBook(path);
            var old = new { name = "Bluegill", length = 5.7, date = "7/12/24 · Noon" };
            var fish = new CatchRecord("Rainbow trout", 13.2, "Silver spoon", "Rod lift", 9.6, "3/12/25 · 5:40 PM");
            var bad = book.Preview(Export("file", old, new { name = "Unknown", length = 4 }, new { length = "oops" }));
            Check(bad.Invalid.SequenceEqual([2, 3]));
            Reject(() => book.Import(bad));
            Check(!File.Exists(path));
            var first = Export("file", old, old);
            Check(book.Import(book.Preview(first)) == 2);
            var reopened = new CatchBook(path);
            Check(reopened.Import(reopened.Preview(first)) == 0);
            Check(reopened.Import(reopened.Preview(Export("file", fish, old, old))) == 1);
            Check(reopened.Import(reopened.Preview(first)) == 0);
            var cross = reopened.Preview(Export("loopback", fish, old));
            Reject(() => reopened.Import(cross));
            Check(reopened.Import(cross, new HashSet<int> { 2 }) == 1);
            Check(new CatchBook(path + ".bak").Records.Count == 3);
            var patterned = fish with { Pattern = 3 };
            Check(reopened.Land(patterned));
            Check(!(fish with { Pattern = -1 }).Valid && !(fish with { Pattern = 4 }).Valid);
            var reads = new CatchBook(path).Records;
            Check(reads.Count == 5 && reads[0] == patterned && reads[^1].Pattern == null && reads[^1].Date == old.date && reads[^1].Depth == null);
            Check(!book.Land(fish) && book.Error != null && new CatchBook(path).Records.Count == 5);
            var combined = new CatchBook(Path.Combine(dir, "combined.json"));
            const string chrome = "Chrome home | http://127.0.0.1:4173";
            const string safari = "Safari home | http://127.0.0.1:4173";
            var latest = fish with { Date = "12/14/2026 · 10:01 AM" };
            var prior = fish with { Date = "3/12/2025 · 5:38 PM" };
            Check(combined.Land(latest));
            Check(combined.Import(combined.Preview(Export(chrome, fish))) == 1);
            var sameUrl = combined.Preview(Export(safari, fish, prior, old));
            Check(sameUrl.Overlap.SequenceEqual([1]));
            Reject(() => combined.Import(sameUrl));
            Check(combined.Import(sameUrl, new HashSet<int> { 1 }) == 2);
            Check(combined.Records.Take(3).SequenceEqual([latest, fish, prior]) && combined.Records[3].Date == old.date);
            Check(combined.Import(combined.Preview(Export(safari, fish, prior, old))) == 0);
            File.WriteAllText(path, "{bad");
            var corrupt = new CatchBook(path);
            Check(!corrupt.Land(fish) && corrupt.Error != null && File.ReadAllText(path) == "{bad");
            Console.WriteLine("Catch history, overlapping sources, backups, failed writes and reload passed.");
        }
        finally { Directory.Delete(dir, true); }
    }
}
