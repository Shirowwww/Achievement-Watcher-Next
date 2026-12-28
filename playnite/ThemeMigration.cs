using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace AwNext.Playnite
{
    public enum ThemeState
    {
        Convertible,
        NotConvertible,
        Converted,
    }

    public sealed class ThemeInfo
    {
        public string Folder { get; set; }
        public string Name { get; set; }

        /// <summary>A theme for Playnite's fullscreen mode, from the Mode line of its theme.yaml.</summary>
        public bool Fullscreen { get; set; }

        /// <summary>The name shown in the settings, set by the view model with its localized suffix.</summary>
        public string Label { get; set; }

        public ThemeState State { get; set; }

        /// <summary>Why a theme cannot be converted, or what a partial conversion leaves out; empty otherwise.</summary>
        public string Reason { get; set; } = string.Empty;

        /// <summary>Convertible, but some views read what only Playnite Achievements or SuccessStory provide; those stay as they are.</summary>
        public bool Partial { get; set; }
    }

    public sealed class ThemeMigrationException : Exception
    {
        public ThemeMigrationException(string message, Exception inner = null) : base(message, inner)
        {
        }
    }

    /// <summary>
    /// Rewrites a desktop theme made for SuccessStory, or moved to Playnite Achievements, so its slots
    /// and bindings read AW Next. Only the known contract is renamed, every changed file is copied to
    /// AwNext_backup first, and a theme that uses anything else is left alone, never half converted.
    /// </summary>
    public sealed class ThemeMigration
    {
        public const string BackupFolderName = "AwNext_backup";
        public const string OurSource = "AwNext";
        public const string OurTitleKey = "LOCAwNextAchievements";

        private static readonly string[] LegacyControls =
        {
            "PluginButton", "PluginViewItem", "PluginProgressBar", "PluginCompactList", "PluginCompactLocked",
            "PluginCompactUnlocked", "PluginChart", "PluginUserStats", "PluginList",
        };

        // Playnite Achievements' modern control names, each the twin of one SuccessStory control.
        private static readonly Dictionary<string, string> ModernControls = new Dictionary<string, string>
        {
            ["AchievementButton"] = "PluginButton",
            ["AchievementBarChart"] = "PluginChart",
            ["AchievementCompactList"] = "PluginCompactList",
            ["AchievementCompactLockedList"] = "PluginCompactLocked",
            ["AchievementCompactUnlockedList"] = "PluginCompactUnlocked",
            ["AchievementDataGrid"] = "PluginList",
            ["AchievementProgressBar"] = "PluginProgressBar",
            ["AchievementStats"] = "PluginUserStats",
            ["AchievementViewItem"] = "PluginViewItem",
        };

        private static readonly Dictionary<string, string> Paths = new Dictionary<string, string>
        {
            ["HasData"] = "HasData",
            ["HasAchievements"] = "HasData",
            ["Total"] = "Total",
            ["AchievementCount"] = "Total",
            ["Unlocked"] = "Unlocked",
            ["UnlockedCount"] = "Unlocked",
            ["Locked"] = "Locked",
            ["LockedCount"] = "Locked",
            ["Percent"] = "Percent",
            ["ProgressPercentage"] = "Percent",
            ["Is100Percent"] = "Is100Percent",
            ["IsCompleted"] = "IsCompleted",
            ["EnableIntegrationViewItem"] = "EnableIntegrationViewItem",
        }.Concat(RarityPaths()).Concat(LibraryPaths()).Concat(ListPaths()).ToDictionary(p => p.Key, p => p.Value);

        // Playnite Achievements' lists and their keys, under the same names on ThemeData (ThemeDataLists.cs).
        private static IEnumerable<KeyValuePair<string, string>> ListPaths()
        {
            var keyed = new[] { "DynamicAchievements", "DynamicCategorySummaries", "DynamicGameSummaries" }
                .SelectMany(list => new[] { "Filter", "Sort", "SortDirection" }
                    .SelectMany(part => new[] { "Key", "Label", "Options" }.Select(field => list + part + field)))
                .Concat(new[] { "Key", "Label", "Options" }.Select(field => "DynamicGameSummariesProvider" + field));
            var names = new[]
            {
                "DynamicAchievements", "DynamicAchievementCategoryLabelFilterOptions", "DynamicAchievementsCategoryLabelFilterKey",
                "DynamicAchievementsCategoryLabelFilterLabel", "DynamicCategorySummaries", "HasCategorySummaries", "DynamicGameSummaries",
                "GameSummariesDesc", "GameSummariesAsc", "CompletedGamesDesc", "CompletedGamesAsc", "AllGamesWithAchievements",
                "OpenManageAchievementsWindow", "SingleGameRefreshCommand",
                "FullRefreshCommand", "InstalledRefreshCommand", "RecentRefreshCommand", "FavoritesRefreshCommand",
            };
            var providers = ThemeKeys.Providers.Select(key => key + "Games");
            return keyed.Concat(names).Concat(providers).Select(name => new KeyValuePair<string, string>(name, name));
        }

        // Playnite Achievements' library-wide names, modern (ModernTheme) then legacy (LegacyData).
        // Local, not a static field: Paths is built first, before a later field would be set.
        private static IEnumerable<KeyValuePair<string, string>> LibraryPaths()
        {
            var names = new[]
            {
                "CollectorScore", "CollectorLevel", "CollectorLevelProgress", "CollectorRank", "CollectorMastery",
                "PrestigeScore", "PrestigeLevel", "PrestigeLevelProgress", "PrestigeRank", "PrestigeMastery",
                "TotalTrophies", "PlatinumTrophies", "GoldTrophies", "SilverTrophies", "BronzeTrophies", "Level", "LevelProgress", "Rank",
                "GSTotal", "GSPlat", "GS90", "GS30", "GS15", "GSScore", "GSLevel", "GSLevelProgress", "GSRank",
            };
            var counts = new[] { "TotalCommon", "TotalUncommon", "TotalRare", "TotalUltraRare", "TotalRareAndUltraRare", "TotalOverall" }
                .SelectMany(bucket => new[] { "Unlocked", "Total", "Locked" }.Select(field => bucket + "." + field));
            return names.Concat(counts).Select(name => new KeyValuePair<string, string>(name, "Library." + name));
        }

        // A game's counts by rarity: Playnite Achievements' four tiers, and SuccessStory's spelling
        // (UnLocked, NoCommon for uncommon), both counted with Playnite Achievements' thresholds.
        private static IEnumerable<KeyValuePair<string, string>> RarityPaths()
        {
            var tiers = new Dictionary<string, string> { ["Common"] = "Common", ["Uncommon"] = "Uncommon", ["NoCommon"] = "Uncommon", ["Rare"] = "Rare", ["UltraRare"] = "UltraRare" };
            var fields = new Dictionary<string, string> { ["Unlocked"] = "Unlocked", ["UnLocked"] = "Unlocked", ["Total"] = "Total", ["Locked"] = "Locked" };
            return tiers.SelectMany(tier => fields.Select(field => new KeyValuePair<string, string>(tier.Key + "." + field.Key, tier.Value + "." + field.Value)));
        }

        private const string Owners = "SuccessStory|PlayniteAchievements";
        private static readonly Regex ControlName = new Regex(@"(?<![A-Za-z0-9_])(?:" + Owners + @")_([A-Za-z0-9_]+)(?![A-Za-z0-9_])");
        private static readonly Regex StatusPlugin = new Regex(@"(\{PluginStatus\s[^{}]*?Plugin=)(?:" + Owners + @"|playnite-successstory-plugin)(?![A-Za-z0-9_-])");
        private static readonly Regex SettingsPathFirst = new Regex(@"Plugin=(?:" + Owners + @")(\s*,\s*Path=)([A-Za-z0-9_.]+)");
        private static readonly Regex SettingsPathLast = new Regex(@"(Path=)([A-Za-z0-9_.]+)(\s*,\s*)Plugin=(?:" + Owners + @")(?![A-Za-z0-9_])");
        private static readonly Regex LeftoverPlugin = new Regex(@"(?<!Path=[A-Za-z0-9_.]+\s*,\s*)Plugin=(?:" + Owners + @"|playnite-successstory-plugin)(?![A-Za-z0-9_-])(?!\s*,\s*Path=)");
        private static readonly Regex TitleKey = new Regex(@"(\{(?:Dynamic|Static)Resource\s+(?:ResourceKey=)?)LOC(?:SuccessStory|PlayniteAchievements)Achievements(?=\s*\})");
        private static readonly Regex Url = new Regex(@"[A-Za-z][A-Za-z0-9+.-]*://[^\s""'<>]*");

        private readonly string manifestId;

        public ThemeMigration(string manifestId)
        {
            if (string.IsNullOrWhiteSpace(manifestId))
            {
                throw new ArgumentException("The extension's manifest id is required.", nameof(manifestId));
            }

            this.manifestId = manifestId.Trim();
        }

        /// <summary>The Id line of extension.yaml, so the id lives in one place.</summary>
        public static string ReadManifestId(string extensionYaml)
        {
            var line = File.ReadAllLines(extensionYaml).FirstOrDefault(l => l.StartsWith("Id:", StringComparison.Ordinal));
            var id = line?.Substring(3).Trim() ?? string.Empty;
            if (id.Length == 0)
            {
                throw new ThemeMigrationException($"No Id in {extensionYaml}.");
            }

            return id;
        }

        /// <summary>The themes under Themes\Desktop and Themes\Fullscreen that use SuccessStory or Playnite Achievements.</summary>
        public List<ThemeInfo> Discover(params string[] themeRoots)
        {
            return themeRoots
                .Where(Directory.Exists)
                .SelectMany(Directory.GetDirectories)
                .Select(Inspect)
                .Where(theme => theme != null)
                .OrderBy(theme => theme.Name, StringComparer.CurrentCultureIgnoreCase)
                .ToList();
        }

        /// <summary>What can be done with one theme, or null when it has nothing for us.</summary>
        public ThemeInfo Inspect(string themeFolder)
        {
            var name = ManifestValue(themeFolder, "Name");
            var theme = new ThemeInfo
            {
                Folder = themeFolder,
                Name = name.Length > 0 ? name : Path.GetFileName(themeFolder),
                Fullscreen = string.Equals(ManifestValue(themeFolder, "Mode"), "Fullscreen", StringComparison.OrdinalIgnoreCase),
            };
            try
            {
                var plan = PlanFor(themeFolder);
                if (IsConverted(themeFolder, plan))
                {
                    theme.State = ThemeState.Converted;
                    return theme;
                }

                if (plan.Unsupported.Count > 0)
                {
                    theme.Reason = string.Join(", ", plan.Unsupported.Take(3));
                    if (plan.Changes.Count == 0)
                    {
                        theme.State = ThemeState.NotConvertible;
                        return theme;
                    }
                }

                // A theme with views of its own for the other plugin (Solaris' achievement windows)
                // still converts the rest; what AW Next cannot fill keeps reading the other plugin.
                theme.State = ThemeState.Convertible;
                theme.Partial = plan.Unsupported.Count > 0;
                return plan.Changes.Count > 0 ? theme : null;
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
            {
                theme.State = ThemeState.NotConvertible;
                theme.Reason = e.Message;
                return theme;
            }
        }

        /// <summary>Rewrites the theme; returns how many files changed. Throws, with nothing left changed, on failure.</summary>
        public int Convert(string themeFolder)
        {
            var backup = Path.Combine(themeFolder, BackupFolderName);
            var plan = PlanFor(themeFolder);
            if (IsConverted(themeFolder, plan))
            {
                throw new ThemeMigrationException("This theme already uses AW Next.");
            }

            if (plan.Changes.Count == 0)
            {
                throw new ThemeMigrationException(plan.Unsupported.Count > 0
                    ? "This theme uses only what AW Next cannot provide: " + string.Join(", ", plan.Unsupported.Take(5))
                    : "This theme has nothing to convert.");
            }

            // After a theme update, the files it replaced get a fresh backup entry; the others keep
            // the original saved by the first conversion, still the only copy of it.
            Write(backup, plan.Changes, Directory.Exists(backup));
            return plan.Changes.Count;
        }

        // Converted means our backup is there and nothing is left to rename. A theme updated since
        // its conversion names SuccessStory again: restoring the old backup over it would undo the update.
        private static bool IsConverted(string themeFolder, Plan plan) =>
            Directory.Exists(Path.Combine(themeFolder, BackupFolderName)) && plan.Changes.Count == 0;

        /// <summary>Puts back every file the conversion changed, then removes the backup.</summary>
        public int Revert(string themeFolder)
        {
            var backup = Path.Combine(themeFolder, BackupFolderName);
            if (!Directory.Exists(backup))
            {
                throw new ThemeMigrationException("This theme has no AW Next backup to restore.");
            }

            var files = Directory.GetFiles(backup, "*", SearchOption.AllDirectories);
            foreach (var saved in files)
            {
                Restore(saved, Path.Combine(themeFolder, saved.Substring(backup.Length + 1)));
            }

            DeleteBackup(backup);
            return files.Length;
        }

        private void Write(string backup, List<FileChange> changes, bool backupExisted)
        {
            var written = new List<FileChange>();
            try
            {
                foreach (var change in changes)
                {
                    var saved = Path.Combine(backup, change.RelativePath);
                    Directory.CreateDirectory(Path.GetDirectoryName(saved));
                    if (!HoldsTheOriginalOf(saved, change))
                    {
                        Restore(change.FullPath, saved);
                    }

                    written.Add(change);
                    File.WriteAllBytes(change.FullPath, change.Bytes);
                }
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
            {
                RollBack(backup, written, backupExisted);
                throw new ThemeMigrationException($"The theme could not be converted, nothing was changed: {e.Message}", e);
            }
        }

        // The file was converted by a version that knew fewer names: the backup is still what it came from.
        private bool HoldsTheOriginalOf(string saved, FileChange change)
        {
            var original = File.Exists(saved) ? PlanFile(saved, change.RelativePath, new List<string>()) : null;
            return original != null && original.Bytes.SequenceEqual(change.Bytes);
        }

        // A failed rollback is reported with the backup kept, so the user can still restore by hand.
        // A backup from an earlier conversion stays: it holds the originals of the other files.
        private static void RollBack(string backup, List<FileChange> written, bool backupExisted)
        {
            try
            {
                written.ForEach(change => Restore(Path.Combine(backup, change.RelativePath), change.FullPath));
                if (!backupExisted)
                {
                    DeleteBackup(backup);
                }
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
            {
                throw new ThemeMigrationException($"The conversion failed and could not be undone; the original files are in {backup}: {e.Message}", e);
            }
        }

        private static void Restore(string saved, string target)
        {
            if (File.Exists(target))
            {
                File.SetAttributes(target, FileAttributes.Normal);
            }

            File.Copy(saved, target, true);
        }

        private static void DeleteBackup(string backup)
        {
            foreach (var file in Directory.GetFiles(backup, "*", SearchOption.AllDirectories))
            {
                File.SetAttributes(file, FileAttributes.Normal);
            }

            Directory.Delete(backup, true);
        }

        private Plan PlanFor(string themeFolder)
        {
            var plan = new Plan();
            var root = Path.GetFullPath(themeFolder).TrimEnd(Path.DirectorySeparatorChar);
            var files = Directory.GetFiles(root, "*.xaml", SearchOption.AllDirectories)
                .Where(f => !f.Substring(root.Length + 1).StartsWith(BackupFolderName + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                .OrderBy(f => f, StringComparer.Ordinal);
            foreach (var file in files)
            {
                var relative = file.Substring(root.Length + 1);
                var change = PlanFile(file, relative, plan.Unsupported);
                if (change != null)
                {
                    plan.Changes.Add(change);
                }
            }

            plan.Unsupported = plan.Unsupported.Distinct().ToList();
            return plan;
        }

        private FileChange PlanFile(string file, string relative, List<string> unsupported)
        {
            var bytes = File.ReadAllBytes(file);
            var text = TextFile.Decode(bytes, out var encoding, out var preamble);
            if (text == null)
            {
                var raw = Encoding.GetEncoding(28591).GetString(bytes);
                if (raw.Contains("SuccessStory") || raw.Contains("PlayniteAchievements"))
                {
                    unsupported.Add(relative + " (not UTF-8)");
                }

                return null;
            }

            var rewritten = Rewrite(text, out var missing);
            unsupported.AddRange(missing);
            if (rewritten == text)
            {
                return null;
            }

            return new FileChange { FullPath = file, RelativePath = relative, Bytes = preamble.Concat(encoding.GetBytes(rewritten)).ToArray() };
        }

        /// <summary>
        /// The text with every known SuccessStory or Playnite Achievements name moved to AW Next; what
        /// has no AW Next counterpart is listed in <paramref name="unsupported"/>. Text inside a URL is kept.
        /// </summary>
        public string Rewrite(string text, out List<string> unsupported)
        {
            var missing = new List<string>();
            var urls = Url.Matches(text).Cast<Match>().Select(m => Tuple.Create(m.Index, m.Index + m.Length)).ToList();
            Func<Match, bool> inUrl = m => urls.Any(u => m.Index >= u.Item1 && m.Index < u.Item2);

            var result = ControlName.Replace(text, m => inUrl(m) ? m.Value : RenameControl(m, missing));
            result = StatusPlugin.Replace(result, m => inUrl(m) ? m.Value : m.Groups[1].Value + manifestId);
            result = SettingsPathFirst.Replace(result, m => inUrl(m) ? m.Value : RenamePath(m.Value, "Plugin=" + OurSource + m.Groups[1].Value, m.Groups[2].Value, string.Empty, missing));
            result = SettingsPathLast.Replace(result, m => inUrl(m) ? m.Value : RenamePath(m.Value, m.Groups[1].Value, m.Groups[2].Value, m.Groups[3].Value + "Plugin=" + OurSource, missing));
            result = TitleKey.Replace(result, m => inUrl(m) ? m.Value : m.Groups[1].Value + OurTitleKey);

            var leftovers = Url.Matches(result).Cast<Match>().Select(m => Tuple.Create(m.Index, m.Index + m.Length)).ToList();
            missing.AddRange(LeftoverPlugin.Matches(result).Cast<Match>()
                .Where(m => !leftovers.Any(u => m.Index >= u.Item1 && m.Index < u.Item2))
                .Select(m => m.Value + " (no Path)"));
            unsupported = missing.Distinct().ToList();
            return result;
        }

        private static string RenameControl(Match m, List<string> missing)
        {
            var name = m.Groups[1].Value;
            if (Array.IndexOf(LegacyControls, name) >= 0)
            {
                return OurSource + "_" + name;
            }

            if (ModernControls.TryGetValue(name, out var legacy))
            {
                return OurSource + "_" + legacy;
            }

            missing.Add(m.Value);
            return m.Value;
        }

        private static string RenamePath(string original, string before, string path, string after, List<string> missing)
        {
            var bare = Regex.Replace(path, "^(?:ModernTheme|LegacyData)\\.", string.Empty);
            if (Paths.TryGetValue(bare, out var ours))
            {
                return before + ours + after;
            }

            missing.Add("Path=" + path);
            return original;
        }

        /// <summary>One top-level value of the theme's theme.yaml, or empty when it cannot be read.</summary>
        private static string ManifestValue(string themeFolder, string key)
        {
            var yaml = Path.Combine(themeFolder, "theme.yaml");
            try
            {
                var prefix = key + ":";
                var line = File.Exists(yaml) ? File.ReadAllLines(yaml).FirstOrDefault(l => l.StartsWith(prefix, StringComparison.Ordinal)) : null;
                return line?.Substring(prefix.Length).Trim().Trim('"', '\'') ?? string.Empty;
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
            {
                return string.Empty;
            }
        }

        private sealed class Plan
        {
            public List<FileChange> Changes = new List<FileChange>();
            public List<string> Unsupported = new List<string>();
        }

        private sealed class FileChange
        {
            public string FullPath;
            public string RelativePath;
            public byte[] Bytes;
        }
    }

    /// <summary>A text file read and written back byte for byte: same BOM, same encoding, same line endings.</summary>
    internal static class TextFile
    {
        /// <summary>The text, or null when the bytes are not valid UTF-8 or UTF-16.</summary>
        public static string Decode(byte[] bytes, out Encoding encoding, out byte[] preamble)
        {
            var candidates = new Encoding[]
            {
                new UTF8Encoding(true, true),
                new UnicodeEncoding(false, true, true),
                new UnicodeEncoding(true, true, true),
            };
            encoding = candidates.FirstOrDefault(e => StartsWith(bytes, e.GetPreamble())) ?? new UTF8Encoding(false, true);
            preamble = encoding.GetPreamble();
            try
            {
                return encoding.GetString(bytes, preamble.Length, bytes.Length - preamble.Length);
            }
            catch (DecoderFallbackException)
            {
                return null;
            }
        }

        private static bool StartsWith(byte[] bytes, byte[] prefix) =>
            prefix.Length > 0 && bytes.Length >= prefix.Length && !prefix.Where((b, i) => bytes[i] != b).Any();
    }
}
