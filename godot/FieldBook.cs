using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

public sealed record Passage(string Kind, string Text);
public sealed record Chapter(string Id, string Group, string Title, string Lead, Passage[] Blocks,
    int? Fish = null, string[]? Locations = null)
{
    private readonly string content = Lead + " " + string.Join(" ", Locations ?? []) + " " +
        Regex.Replace(string.Join(" ", Blocks.Select(b => b.Text)), @"\[/?url[^\]]*\]", "");

    public static Chapter[] Read(string json) =>
        JsonSerializer.Deserialize<Chapter[]>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;

    public static Chapter[] Search(Chapter[] pages, string query)
    {
        string term = query.Trim();
        bool Has(string s) => s.Contains(term, StringComparison.OrdinalIgnoreCase);
        return pages.Where(p => Has(p.Title) || Has(p.content)).OrderByDescending(p => Has(p.Title)).ToArray();
    }
}

// Each species has four north-up maps in spring-to-winter order.
public sealed record Season(int Lo, int Hi, byte[] Density)
{
    public const int Width = 40, Height = 54, Step = 40;
    public static readonly string[] Names = ["Spring", "Summer", "Fall", "Winter"];

    public static Season Read(byte[] survey, int fish, int quarter)
    {
        const int size = Width * Height + 2;
        if (survey.Length != 6 * 4 * size) throw new InvalidDataException("Incomplete seasonal atlas");
        int i = (fish * 4 + quarter) * size;
        return new(survey[i], survey[i + 1], survey[(i + 2)..(i + size)]);
    }
}
