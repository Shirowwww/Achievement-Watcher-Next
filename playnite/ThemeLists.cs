using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Input;
using Playnite.SDK;

namespace AwNext.Playnite
{
    /// <summary>
    /// The keys of the lists themes bind (DynamicAchievements, DynamicGameSummaries...), spelled as
    /// Playnite Achievements spells them (DynamicThemeViewKeys), so a theme's saved keys keep working.
    /// </summary>
    public static class ThemeKeys
    {
        public const string All = "All";
        public const string Unlocked = "Unlocked";
        public const string Locked = "Locked";
        public const string Visible = "Visible";
        public const string Hidden = "Hidden";
        public const string InProgress = "InProgress";
        public const string NoProgress = "NoProgress";
        public const string HasNotes = "HasNotes";
        public const string NoNotes = "NoNotes";
        public const string Capstone = "Capstone";
        public const string Common = "Common";
        public const string Uncommon = "Uncommon";
        public const string Rare = "Rare";
        public const string UltraRare = "UltraRare";
        public const string Platinum = "Platinum";
        public const string Gold = "Gold";
        public const string Silver = "Silver";
        public const string Bronze = "Bronze";
        public const string Completed = "Completed";
        public const string Incomplete = "Incomplete";
        public const string Started = "Started";
        public const string NotStarted = "NotStarted";
        public const string Played = "Played";
        public const string Unplayed = "Unplayed";
        public const string HasLastUnlock = "HasLastUnlock";
        public const string NoLastUnlock = "NoLastUnlock";
        public const string Default = "Default";
        public const string Name = "Name";
        public const string Provider = "Provider";
        public const string Progress = "Progress";
        public const string AchievementCount = "AchievementCount";
        public const string Status = "Status";
        public const string CollectionScore = "CollectionScore";
        public const string PrestigeScore = "PrestigeScore";
        public const string UnlockTime = "UnlockTime";
        public const string Rarity = "Rarity";
        public const string LastUnlock = "LastUnlock";
        public const string LastPlayed = "LastPlayed";
        public const string UnlockedCount = "UnlockedCount";
        public const string Ascending = "Ascending";
        public const string Descending = "Descending";

        // Only what AW Next's data can answer: no notes, capstones, trophy types or tags here.
        public static readonly string[] AchievementFilters = { All, Unlocked, Locked, InProgress, NoProgress, Common, Uncommon, Rare, UltraRare };
        public static readonly string[] AchievementSorts = { Default, Name, UnlockTime, Rarity, Status, Progress, CollectionScore, PrestigeScore };
        public static readonly string[] CategoryFilters = { All, Completed, Incomplete };
        public static readonly string[] CategorySorts = { Default, Name, Progress };
        public static readonly string[] GameFilters = { All, Completed, Incomplete, NotStarted, Played, Unplayed };
        public static readonly string[] GameSorts = { Name, Provider, Progress, LastUnlock, LastPlayed, UnlockedCount, AchievementCount };
        public static readonly string[] Directions = { Descending, Ascending };

        /// <summary>Playnite Achievements' provider keys, one list each on the settings root (SteamGames...).</summary>
        public static readonly string[] Providers =
        {
            "Steam", "GOG", "Epic", "BattleNet", "EA", "Xbox", "PSN", "RetroAchievements", "Apple", "GooglePlay",
            "Hoyoverse", "Ubisoft", "RPCS3", "Xenia", "ShadPS4", "GameJolt", "Riot", "FFXIV", "Manual",
        };

        private static readonly Dictionary<string, string> ProviderNames = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["Steam"] = "Steam",
            ["GOG"] = "GOG",
            ["Epic"] = "Epic Games",
            ["Ubisoft"] = "Ubisoft Connect",
        };

        // Playnite's own libraries for the stores AW Next reads itself (official sources). Others,
        // and games added by hand, belong to no provider list: their source cannot be told.
        private static readonly Dictionary<Guid, string> LibraryProviders = new Dictionary<Guid, string>
        {
            [Guid.Parse("CB91DFC9-B977-43BF-8E70-55F46E410FAB")] = "Steam",
            [Guid.Parse("AEBE8B7C-6DC3-4A66-AF31-E7375C6B5E9E")] = "GOG",
            [Guid.Parse("00000002-DBD1-46C6-B5D0-B1BA559D10E4")] = "Epic",
            [Guid.Parse("C2F038E5-8B92-4877-91F1-DA9094155FC5")] = "Ubisoft",
        };

        private static readonly Dictionary<string, string> English = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [All] = "All", [Unlocked] = "Unlocked", [Locked] = "Locked", [Visible] = "Visible", [Hidden] = "Hidden",
            [InProgress] = "In progress", [NoProgress] = "No progress", [Common] = "Common", [Uncommon] = "Uncommon",
            [Rare] = "Rare", [UltraRare] = "Ultra rare", [Completed] = "Completed", [Incomplete] = "Incomplete",
            [Started] = "Started", [NotStarted] = "Not started", [Played] = "Played", [Unplayed] = "Unplayed",
            [Default] = "Default", [Name] = "Name", [Provider] = "Platform", [Progress] = "Progress",
            [AchievementCount] = "Achievement count", [Status] = "Status", [CollectionScore] = "Collection score",
            [PrestigeScore] = "Prestige score", [UnlockTime] = "Unlock time", [Rarity] = "Rarity",
            [LastUnlock] = "Last unlock", [LastPlayed] = "Last played", [UnlockedCount] = "Unlocked count",
            [Ascending] = "Ascending", [Descending] = "Descending",
        };

        /// <summary>The provider list a Playnite game belongs to, or null.</summary>
        public static string ProviderOf(Guid libraryPluginId) =>
            LibraryProviders.TryGetValue(libraryPluginId, out var key) ? key : null;

        public static string ProviderName(string key) =>
            string.IsNullOrWhiteSpace(key) || Same(key, All) ? Label(All) : ProviderNames.TryGetValue(key, out var name) ? name : key;

        /// <summary>The key as spelled in <paramref name="known"/> (keys match in any case), or the key itself.</summary>
        public static string Canonical(string key, IEnumerable<string> known) =>
            known.FirstOrDefault(k => Same(k, key)) ?? key;

        public static bool Same(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

        /// <summary>The key's label in Playnite's language; a key AW Next does not know names itself.</summary>
        public static string Label(string key)
        {
            if (string.IsNullOrWhiteSpace(key))
            {
                return string.Empty;
            }

            if (!English.TryGetValue(key, out var fallback))
            {
                return key;
            }

            // Outside Playnite (tests) or for a missing string, Playnite answers "<!key!>".
            var text = ResourceProvider.GetString("LOCAwNextList" + Canonical(key, English.Keys));
            return string.IsNullOrWhiteSpace(text) || text.StartsWith("<!", StringComparison.Ordinal) ? fallback : text;
        }
    }

    /// <summary>One choice of a theme's filter or sort box, shaped like Playnite Achievements' DynamicThemeOption.</summary>
    public sealed class ThemeOption
    {
        public ThemeOption(string key, string label, int count = 0)
        {
            Key = key ?? string.Empty;
            Label = label ?? Key;
            Count = Math.Max(0, count);
        }

        public string Key { get; }
        public string Label { get; }
        public int Count { get; }

        public override string ToString() => Label;

        /// <summary>The keys in order, plus the selected one when a theme set a key not listed.</summary>
        public static List<ThemeOption> For(IEnumerable<string> keys, string selected)
        {
            var list = keys.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (!string.IsNullOrWhiteSpace(selected) && !list.Any(k => ThemeKeys.Same(k, selected)))
            {
                list.Add(selected);
            }

            return list.Select(k => new ThemeOption(k, ThemeKeys.Label(k))).ToList();
        }

        public static bool Lists(IEnumerable<ThemeOption> options, string key) => options.Any(o => ThemeKeys.Same(o.Key, key));
    }

    /// <summary>
    /// One achievement of the selected game, with the item names Playnite Achievements' AchievementDetail
    /// gives themes (Name, IsUnlock, DateUnlocked, Rarity, RarityText...). The text of a hidden one is
    /// real: themes cover it themselves on IsHidden, as they do with that plugin.
    /// </summary>
    public sealed class ThemeAchievement : ObservableObject
    {
        private const long MaxUnixSeconds = 253402300799;
        private object icon;

        public string Name { get; private set; }
        public string DisplayName => Name;
        public string Description { get; private set; }

        /// <summary>The picture, set once IconLoader has it (AW Next's own pictures need its login).</summary>
        public object Icon { get => icon; set => SetValue(ref icon, value); }

        public bool Unlocked { get; private set; }
        public bool IsUnlock => Unlocked;
        public bool Hidden { get; private set; }
        public bool IsHidden => Hidden;
        public DateTime? UnlockTimeUtc { get; private set; }
        public DateTime? DateUnlocked => UnlockTimeUtc?.ToLocalTime();
        public double? GlobalPercentUnlocked { get; private set; }
        public double? Percent => GlobalPercentUnlocked;

        /// <summary>A tier, compared by themes as Value="UltraRare" like Playnite Achievements' RarityTier.</summary>
        public RarityTier Rarity { get; private set; }

        public string RarityText => GlobalPercentUnlocked.HasValue
            ? GlobalPercentUnlocked.Value.ToString("0.#", CultureInfo.CurrentCulture) + "%"
            : ThemeKeys.Label(Rarity.ToString());

        // AW Next has no points, trophy types or categories: null hides those parts of a theme.
        public int? Points => null;
        public int? ScaledPoints => null;
        public string Category => null;
        public string TrophyType => null;
        public int? ProgressNum { get; private set; }
        public int? ProgressDenom { get; private set; }
        public int CollectionScore => global::AwNext.Playnite.Rarity.CollectorValue(Rarity);
        public int PrestigeScore => global::AwNext.Playnite.Rarity.PrestigeValue(GlobalPercentUnlocked);

        internal string IconUrl { get; private set; }

        /// <summary>The place in the Default order: unlocked newest first, then locked in AW Next's order.</summary>
        internal int Order { get; private set; }

        internal double RaritySortValue
        {
            get
            {
                var band = (3 - (int)Rarity) * 1000000.0;
                return band + (GlobalPercentUnlocked.HasValue ? Math.Round(GlobalPercentUnlocked.Value * 1000, MidpointRounding.AwayFromZero) : 999999);
            }
        }

        internal double ProgressRatio => Unlocked ? 1 : ProgressDenom > 0 ? Math.Min(1.0, (double)ProgressNum.GetValueOrDefault() / ProgressDenom.Value) : 0;

        /// <summary>The selected game's achievements in the Default order.</summary>
        public static List<ThemeAchievement> From(IEnumerable<BridgeAchievement> achievements)
        {
            var list = (achievements ?? Enumerable.Empty<BridgeAchievement>()).Where(a => a != null).ToList();
            var ordered = list.Where(a => a.Unlocked).OrderByDescending(a => a.UnlockedAt).Concat(list.Where(a => !a.Unlocked));
            return ordered.Select((a, i) => Make(a, i)).ToList();
        }

        private static ThemeAchievement Make(BridgeAchievement a, int order)
        {
            var progress = a.Progress != null && a.Progress.Max > 0 ? a.Progress : null;
            return new ThemeAchievement
            {
                Name = a.Name ?? string.Empty,
                Description = a.Description ?? string.Empty,
                Unlocked = a.Unlocked,
                Hidden = a.Hidden,
                UnlockTimeUtc = a.Unlocked && a.UnlockedAt > 0 && a.UnlockedAt <= MaxUnixSeconds ? DateTimeOffset.FromUnixTimeSeconds(a.UnlockedAt).UtcDateTime : (DateTime?)null,
                GlobalPercentUnlocked = a.Rarity,
                Rarity = global::AwNext.Playnite.Rarity.TierOf(a.Rarity),
                ProgressNum = progress == null ? (int?)null : ToInt(progress.Current),
                ProgressDenom = progress == null ? (int?)null : ToInt(progress.Max),
                IconUrl = string.IsNullOrEmpty(a.Icon) ? a.IconLocked : a.Icon,
                Order = order,
            };
        }

        private static int ToInt(double value) => (int)Math.Max(0, Math.Min(int.MaxValue, Math.Round(value)));

        /// <summary>
        /// Fetches the pictures a few at a time; stops once <paramref name="current"/> says the list
        /// was replaced (another game selected).
        /// </summary>
        public static async Task LoadIconsAsync(IReadOnlyList<ThemeAchievement> items, Func<bool> current, Func<string, Task<object>> load)
        {
            using (var gate = new SemaphoreSlim(6))
            {
                await Task.WhenAll(items.Select(async item =>
                {
                    await gate.WaitAsync().ConfigureAwait(false);
                    try
                    {
                        var image = current() ? await load(item.IconUrl).ConfigureAwait(false) : null;
                        if (image != null)
                        {
                            item.Icon = image;
                        }
                    }
                    finally
                    {
                        gate.Release();
                    }
                })).ConfigureAwait(false);
            }
        }
    }

    /// <summary>What the library lists need of one Playnite game AW Next has achievements for.</summary>
    public sealed class LibraryGame
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public string SortingName { get; set; }

        /// <summary>The game's source in Playnite (Steam, GOG...), what Playnite Achievements shows as Platform.</summary>
        public string Platform { get; set; }

        public string ProviderKey { get; set; }
        public string CoverImagePath { get; set; }
        public DateTime? LastPlayed { get; set; }
        public GameTally Tally { get; set; }
    }

    /// <summary>One game card of the library lists, with Playnite Achievements' GameAchievementSummary names.</summary>
    public sealed class ThemeGameSummary : ObservableObject
    {
        private int progress;
        private int goldCount;
        private int silverCount;
        private int bronzeCount;

        public ThemeGameSummary(LibraryGame game, ICommand open)
        {
            var tally = game.Tally;
            GameId = game.Id;
            Name = game.Name ?? string.Empty;
            SortingName = string.IsNullOrWhiteSpace(game.SortingName) ? Name : game.SortingName;
            Platform = string.IsNullOrWhiteSpace(game.Platform) ? "Unknown" : game.Platform;
            ProviderKey = game.ProviderKey ?? string.Empty;
            ProviderName = ProviderKey.Length > 0 ? ThemeKeys.ProviderName(ProviderKey) : string.Empty;
            CoverImagePath = string.IsNullOrWhiteSpace(game.CoverImagePath) ? null : game.CoverImagePath;
            LastPlayed = game.LastPlayed;
            UnlockedCount = tally.UnlockedCount;
            AchievementCount = tally.AchievementCount;
            IsCompleted = tally.Completed;
            LastUnlockDate = tally.LastUnlock > 0 ? DateTimeOffset.FromUnixTimeSeconds(Math.Min(tally.LastUnlock, 253402300799)).LocalDateTime : DateTime.MinValue;
            progress = AchievementCount > 0 ? (int)Math.Round(100.0 * UnlockedCount / AchievementCount) : 0;
            Common = tally.Of(RarityTier.Common);
            Uncommon = tally.Of(RarityTier.Uncommon);
            Rare = tally.Of(RarityTier.Rare);
            UltraRare = tally.Of(RarityTier.UltraRare);
            RareAndUltraRare = new RarityCount(Rare.Unlocked + UltraRare.Unlocked, Rare.Total + UltraRare.Total);
            Overall = new RarityCount(UnlockedCount, AchievementCount);
            goldCount = RareAndUltraRare.Unlocked;
            silverCount = Uncommon.Unlocked;
            bronzeCount = Common.Unlocked;
            OpenAchievementWindow = open;
            OpenViewAchievementsWindow = open;
            OpenManageAchievementsWindow = open;
        }

        public Guid GameId { get; }
        public string Name { get; }
        public string SortingName { get; }
        public string Platform { get; }
        public string ProviderKey { get; }
        public string ProviderName { get; }

        /// <summary>Null without a cover, so themes show their own placeholder (Solaris tests for null).</summary>
        public string CoverImagePath { get; }
        public string CoverImageObject => CoverImagePath;
        public string CoverImageObjectCached => CoverImagePath;

        // Writable like there: a ProgressBar binds Value two-way unless told otherwise.
        public int Progress { get => progress; set => SetValue(ref progress, Math.Max(0, Math.Min(100, value))); }
        public int GoldCount { get => goldCount; set => SetValue(ref goldCount, Math.Max(0, value)); }
        public int SilverCount { get => silverCount; set => SetValue(ref silverCount, Math.Max(0, value)); }
        public int BronzeCount { get => bronzeCount; set => SetValue(ref bronzeCount, Math.Max(0, value)); }
        public int GS90Count => GoldCount;
        public int GS30Count => SilverCount;
        public int GS15Count => BronzeCount;

        public bool IsCompleted { get; }

        /// <summary>DateTime.MinValue when no unlock carries a date, as there.</summary>
        public DateTime LastUnlockDate { get; }
        public DateTime LatestUnlocked => LastUnlockDate;
        public DateTime? LastPlayed { get; }
        public int UnlockedCount { get; }
        public int AchievementCount { get; }
        public RarityCount Common { get; }
        public RarityCount Uncommon { get; }
        public RarityCount Rare { get; }
        public RarityCount UltraRare { get; }
        public RarityCount RareAndUltraRare { get; }
        public RarityCount Overall { get; }

        /// <summary>All three open AW Next's achievements window: it has nothing to manage.</summary>
        public ICommand OpenAchievementWindow { get; }
        public ICommand OpenViewAchievementsWindow { get; }
        public ICommand OpenManageAchievementsWindow { get; }
    }
}
