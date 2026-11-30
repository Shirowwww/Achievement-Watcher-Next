using System;
using System.Collections.Generic;
using System.Linq;

namespace AwNext.Playnite
{
    /// <summary>One day of the unlocks chart.</summary>
    public sealed class DayCount
    {
        public DateTime Day { get; set; }
        public int Count { get; set; }
    }

    /// <summary>Unlocks per day, drawn by the PluginChart element.</summary>
    public static class UnlockChart
    {
        public const int MinDays = 7;
        public const int MaxDays = 30;

        /// <summary>
        /// Every day from the first unlock to the last, at least a week and at most the last 30 days
        /// of activity, so one busy day never fills the whole width and an old game still fits.
        /// </summary>
        public static List<DayCount> Days(IEnumerable<DateTime> unlockedAt)
        {
            var days = (unlockedAt ?? Enumerable.Empty<DateTime>()).Select(d => d.Date).ToList();
            if (days.Count == 0)
            {
                return new List<DayCount>();
            }

            var last = days.Max();
            var span = (int)(last - days.Min()).TotalDays + 1;
            var length = Math.Max(MinDays, Math.Min(MaxDays, span));
            var counts = days.GroupBy(d => d).ToDictionary(g => g.Key, g => g.Count());
            return Enumerable.Range(0, length)
                .Select(i => last.AddDays(i - length + 1))
                .Select(day => new DayCount { Day = day, Count = counts.TryGetValue(day, out var n) ? n : 0 })
                .ToList();
        }

        /// <summary>Local unlock days of the unlocked achievements that carry a date.</summary>
        public static List<DayCount> Days(IEnumerable<AchievementItem> items) =>
            Days((items ?? Enumerable.Empty<AchievementItem>())
                .Where(i => i.Unlocked && i.UnlockedAt > 0)
                .Select(i => DateTimeOffset.FromUnixTimeSeconds(i.UnlockedAt).LocalDateTime));
    }

    /// <summary>How many icons one compact row shows, and the "+N" for the rest.</summary>
    public static class CompactRow
    {
        public static int Shown(int count, double width, double itemWidth, double moreWidth)
        {
            if (count <= 0 || itemWidth <= 0 || double.IsNaN(width) || width <= 0)
            {
                return 0;
            }

            if (count * itemWidth <= width)
            {
                return count;
            }

            return Math.Max(0, Math.Min(count, (int)Math.Floor((width - moreWidth) / itemWidth)));
        }
    }

    /// <summary>What AW Next knows about one game's unlocks, for the PluginUserStats table.</summary>
    public sealed class UserStats
    {
        public int Unlocked { get; private set; }
        public int Locked { get; private set; }
        public AchievementItem Rarest { get; private set; }
        public AchievementItem Last { get; private set; }

        public static UserStats From(IEnumerable<AchievementItem> items)
        {
            var list = (items ?? Enumerable.Empty<AchievementItem>()).Where(i => i != null).ToList();
            var unlocked = list.Where(i => i.Unlocked).ToList();
            return new UserStats
            {
                Unlocked = unlocked.Count,
                Locked = list.Count - unlocked.Count,
                Rarest = unlocked.Where(i => i.Rarity.HasValue).OrderBy(i => i.Rarity.Value).FirstOrDefault(),
                Last = unlocked.Where(i => i.UnlockedAt > 0).OrderByDescending(i => i.UnlockedAt).FirstOrDefault(),
            };
        }
    }
}
