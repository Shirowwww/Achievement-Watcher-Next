using System;
using System.Collections.Generic;
using System.Linq;

namespace AwNext.Playnite
{
    /// <summary>
    /// How a theme's filter, sort and direction keys narrow and order the lists, by Playnite
    /// Achievements' rules (DynamicThemeFilterEvaluator and its sort tables): a filter is one key
    /// or several joined by "+", keys of one group match any of them, groups all match.
    /// </summary>
    public static class ThemeListRules
    {
        private static readonly char[] Separators = { '+', ',', ';', '|' };
        private static readonly StringComparer Text = StringComparer.CurrentCultureIgnoreCase;

        private static readonly Dictionary<string, string> AchievementGroups = Groups(
            new[] { ThemeKeys.Unlocked, ThemeKeys.Locked },
            new[] { ThemeKeys.InProgress, ThemeKeys.NoProgress },
            new[] { ThemeKeys.Visible, ThemeKeys.Hidden },
            new[] { ThemeKeys.HasNotes, ThemeKeys.NoNotes },
            new[] { ThemeKeys.Capstone },
            new[] { ThemeKeys.Common, ThemeKeys.Uncommon, ThemeKeys.Rare, ThemeKeys.UltraRare },
            new[] { ThemeKeys.Platinum, ThemeKeys.Gold, ThemeKeys.Silver, ThemeKeys.Bronze });

        private static readonly Dictionary<string, string> GameGroups = Groups(
            new[] { ThemeKeys.Completed, ThemeKeys.Incomplete },
            new[] { ThemeKeys.Started, ThemeKeys.NotStarted },
            new[] { ThemeKeys.Played, ThemeKeys.Unplayed },
            new[] { ThemeKeys.HasLastUnlock, ThemeKeys.NoLastUnlock });

        public static bool IsDescending(string direction) => !ThemeKeys.Same(direction, ThemeKeys.Ascending);

        /// <summary>The achievements a filter keeps, in their order; a key it does not know is ignored.</summary>
        public static List<ThemeAchievement> FilterAchievements(IEnumerable<ThemeAchievement> items, string filter, string categoryLabel)
        {
            var kept = Filter(items, filter, AchievementGroups, Matches);
            // AW Next has no categories: every achievement is in Playnite Achievements' "Default" one.
            var anyCategory = string.IsNullOrWhiteSpace(categoryLabel) || ThemeKeys.Same(categoryLabel, ThemeKeys.All) || ThemeKeys.Same(categoryLabel, ThemeKeys.Default);
            return anyCategory ? kept : new List<ThemeAchievement>();
        }

        public static List<ThemeGameSummary> FilterGames(IEnumerable<ThemeGameSummary> items, string provider, string filter)
        {
            var anyProvider = string.IsNullOrWhiteSpace(provider) || ThemeKeys.Same(provider, ThemeKeys.All);
            var mine = (items ?? Enumerable.Empty<ThemeGameSummary>()).Where(g => anyProvider || ThemeKeys.Same(g.ProviderKey, provider));
            return Filter(mine, filter, GameGroups, Matches);
        }

        private static List<T> Filter<T>(IEnumerable<T> items, string filter, Dictionary<string, string> groups, Func<T, string, bool> matches)
        {
            var result = (items ?? Enumerable.Empty<T>()).Where(i => i != null);
            var keyGroups = (filter ?? string.Empty).Split(Separators, StringSplitOptions.RemoveEmptyEntries)
                .Select(k => k.Trim())
                .Where(groups.ContainsKey)
                .GroupBy(k => groups[k], StringComparer.OrdinalIgnoreCase);
            foreach (var group in keyGroups)
            {
                var keys = group.ToArray();
                result = result.Where(item => keys.Any(key => matches(item, key)));
            }

            return result.ToList();
        }

        // No notes, capstones or trophy types in AW Next: their keys honestly match nothing (or all).
        private static bool Matches(ThemeAchievement a, string key)
        {
            switch (ThemeKeys.Canonical(key, AchievementGroups.Keys))
            {
                case ThemeKeys.Unlocked: return a.Unlocked;
                case ThemeKeys.Locked: return !a.Unlocked;
                case ThemeKeys.Visible: return !a.Hidden;
                case ThemeKeys.Hidden: return a.Hidden;
                case ThemeKeys.InProgress: return !a.Unlocked && a.ProgressDenom > 0;
                case ThemeKeys.NoProgress: return !(a.ProgressDenom > 0);
                case ThemeKeys.NoNotes: return true;
                case ThemeKeys.Common: return a.Rarity == RarityTier.Common;
                case ThemeKeys.Uncommon: return a.Rarity == RarityTier.Uncommon;
                case ThemeKeys.Rare: return a.Rarity == RarityTier.Rare;
                case ThemeKeys.UltraRare: return a.Rarity == RarityTier.UltraRare;
                default: return false;
            }
        }

        private static bool Matches(ThemeGameSummary g, string key)
        {
            switch (ThemeKeys.Canonical(key, GameGroups.Keys))
            {
                case ThemeKeys.Completed: return g.IsCompleted;
                case ThemeKeys.Incomplete: return !g.IsCompleted;
                case ThemeKeys.Started: return g.UnlockedCount > 0;
                case ThemeKeys.NotStarted: return g.UnlockedCount <= 0;
                case ThemeKeys.Played: return g.LastPlayed.HasValue;
                case ThemeKeys.Unplayed: return !g.LastPlayed.HasValue;
                case ThemeKeys.HasLastUnlock: return g.LastUnlockDate != DateTime.MinValue;
                case ThemeKeys.NoLastUnlock: return g.LastUnlockDate == DateTime.MinValue;
                default: return true;
            }
        }

        /// <summary>
        /// Unlock time keeps the unlocked ones first whatever the direction; the other keys break
        /// ties by unlock, then by the Default order. Default, or a key AW Next cannot sort by, keeps it.
        /// </summary>
        public static List<ThemeAchievement> SortAchievements(IEnumerable<ThemeAchievement> items, string sortKey, string direction)
        {
            var list = (items ?? Enumerable.Empty<ThemeAchievement>()).Where(a => a != null).ToList();
            var descending = IsDescending(direction);
            var key = ThemeKeys.Canonical(sortKey, ThemeKeys.AchievementSorts);
            if (key == ThemeKeys.UnlockTime)
            {
                return ByUnlock(list.OrderBy(UnlockBucket), descending).ThenBy(a => a.Order).ToList();
            }

            if (key == ThemeKeys.Name)
            {
                return By(list, a => a.Name, descending, Text).ThenBy(a => a.Order).ToList();
            }

            var value = AchievementValue(key);
            if (value == null)
            {
                return list.OrderBy(a => a.Order).ToList();
            }

            return ByUnlock(By(list, value, descending).ThenBy(UnlockBucket), descending).ThenBy(a => a.Order).ToList();
        }

        private static Func<ThemeAchievement, double> AchievementValue(string key)
        {
            switch (key)
            {
                case ThemeKeys.Rarity: return a => a.RaritySortValue;
                case ThemeKeys.Status: return a => a.Unlocked ? 1 : 0;
                case ThemeKeys.Progress: return a => a.ProgressRatio;
                case ThemeKeys.CollectionScore: return a => a.CollectionScore;
                case ThemeKeys.PrestigeScore: return a => a.PrestigeScore;
                default: return null;
            }
        }

        private static int UnlockBucket(ThemeAchievement a) => a.Unlocked && a.UnlockTimeUtc.HasValue ? 0 : a.Unlocked ? 1 : 2;

        private static IOrderedEnumerable<ThemeAchievement> ByUnlock(IOrderedEnumerable<ThemeAchievement> ordered, bool descending) =>
            descending ? ordered.ThenByDescending(a => a.UnlockTimeUtc) : ordered.ThenBy(a => a.UnlockTimeUtc);

        /// <summary>The games in a sort's order, ties broken by name; an unknown key sorts by last unlock.</summary>
        public static List<ThemeGameSummary> SortGames(IEnumerable<ThemeGameSummary> items, string sortKey, string direction)
        {
            var list = (items ?? Enumerable.Empty<ThemeGameSummary>()).Where(g => g != null).ToList();
            var descending = IsDescending(direction);
            IOrderedEnumerable<ThemeGameSummary> ordered;
            switch (ThemeKeys.Canonical(sortKey, ThemeKeys.GameSorts))
            {
                case ThemeKeys.Name:
                    ordered = By(list, g => g.SortingName, descending, Text);
                    break;
                case ThemeKeys.Provider:
                    ordered = By(list, g => g.ProviderName, descending, Text);
                    break;
                case ThemeKeys.Progress:
                    ordered = By(list, g => g.Progress, descending);
                    break;
                case ThemeKeys.LastPlayed:
                    ordered = By(list, g => g.LastPlayed ?? DateTime.MinValue, descending);
                    break;
                case ThemeKeys.UnlockedCount:
                    ordered = By(list, g => g.UnlockedCount, descending);
                    break;
                case ThemeKeys.AchievementCount:
                    ordered = By(list, g => g.AchievementCount, descending);
                    break;
                default:
                    ordered = By(list, g => g.LastUnlockDate, descending);
                    break;
            }

            return ordered.ThenBy(g => g.SortingName, Text).ToList();
        }

        private static IOrderedEnumerable<T> By<T, TKey>(IEnumerable<T> items, Func<T, TKey> key, bool descending, IComparer<TKey> comparer = null)
        {
            var by = comparer ?? Comparer<TKey>.Default;
            return descending ? items.OrderByDescending(key, by) : items.OrderBy(key, by);
        }

        private static Dictionary<string, string> Groups(params string[][] groups)
        {
            var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var group in groups)
            {
                foreach (var key in group)
                {
                    map[key] = group[0];
                }
            }

            return map;
        }
    }
}
