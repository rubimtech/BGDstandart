using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace RuBIM.RevitPlugin.Services;

public sealed class ServerCatalogItem
{
    [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
    [JsonPropertyName("code")] public string Code { get; set; } = string.Empty;
    [JsonPropertyName("categoryPath")] public List<string> CategoryPath { get; set; } = [];
    [JsonPropertyName("meta")] public Models.ComponentMeta? Meta { get; set; }

    public string DisplayTitle =>
        $"{Code} — {Meta?.Title ?? Code} ({string.Join(" / ", CategoryPath)})";
}

internal sealed class ServerLibraryResponse
{
    [JsonPropertyName("components")] public List<ServerCatalogItem> Components { get; set; } = [];
}

public static class RuBimApiClient
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(45) };
    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    public static async Task<List<ServerCatalogItem>> FetchCatalogAsync(string baseUrl)
    {
        string clean = baseUrl.Trim().TrimEnd('/');
        using var resp = await Http.GetAsync($"{clean}/api/library");
        resp.EnsureSuccessStatusCode();
        string json = await resp.Content.ReadAsStringAsync();
        var data = JsonSerializer.Deserialize<ServerLibraryResponse>(json, JsonOpts);
        return data?.Components ?? [];
    }

    public static async Task<byte[]> DownloadComponentRubimAsync(string baseUrl, string componentId)
    {
        string clean = baseUrl.Trim().TrimEnd('/');
        string url = $"{clean}/api/library/export?format=rubim&id={Uri.EscapeDataString(componentId)}";
        using var resp = await Http.GetAsync(url);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadAsByteArrayAsync();
    }

    public static async Task<byte[]> DownloadAllRubimAsync(string baseUrl)
    {
        string clean = baseUrl.Trim().TrimEnd('/');
        using var resp = await Http.GetAsync($"{clean}/api/library/export?format=rubim-all");
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadAsByteArrayAsync();
    }

    public static async Task<Models.RevitReverseSyncResponseDto> PushSyncFromRevitAsync(
        string baseUrl,
        Models.RevitReverseSyncRequestDto payload)
    {
        string clean = baseUrl.Trim().TrimEnd('/');
        string json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        using var resp = await Http.PostAsync($"{clean}/api/library/sync-from-revit", content);
        string body = await resp.Content.ReadAsStringAsync();

        var parsed = JsonSerializer.Deserialize<Models.RevitReverseSyncResponseDto>(body, JsonOpts);
        if (!resp.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                parsed?.Error ?? $"HTTP {(int)resp.StatusCode}: {body}");
        }

        return parsed ?? new Models.RevitReverseSyncResponseDto { Ok = true };
    }
}
