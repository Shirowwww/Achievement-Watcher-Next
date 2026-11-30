using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace AwNext.Playnite
{
    public enum LibrarySort
    {
        RecentUnlock,
        Progress,
        Name,
    }

    /// <summary>One Playnite game AW Next has achievements for, as the sidebar view lists it.</summary>
    public sealed class LibraryRow
    {
        public Guid GameId { get; set; }
        public string Name { get; set; }
        public string IconPath { get; set; }
        public int Unlocked { get; set; }
        public int Total { get; set; }

        /// <summary>Seconds since 1970, 0 when nothing is unlocked or no unlock has a date.</summary>
        public long LastUnlock { get; set; }

        public double Percent => Total > 0 ? Math.Round(100.0 * Unlocked / Total) : 0;
        public string Counts => string.Format(CultureInfo.CurrentCulture, "{0} / {1}", Unlocked, Total);
        public string LastUnlockText => LastUnlock > 0 ? DateTimeOffset.FromUnixTimeSeconds(LastUnlock).LocalDateTime.ToString("d", CultureInfo.CurrentCulture) : string.Empty;
    }

    /// <summary>The sidebar's rows: which games are listed, and in what order.</summary>
    public static class LibraryOverview
    {
        /// <summary>A row for a visible game AW Next found with achievements; null otherwise.</summary>
        public static LibraryRow Row(Guid gameId, string name, bool hidden, string iconPath, BridgeReply reply)
        {
            var game = reply != null && reply.Found ? reply.Game : null;
            if (hidden || game == null || game.Total <= 0)
            {
                return null;
            }

            var achievements = game.Achievements ?? new List<BridgeAchievement>();
            return new LibraryRow
            {
                GameId = gameId,
                Name = name ?? string.Empty,
                IconPath = iconPath,
                Unlocked = Math.Max(0, Math.Min(game.Unlocked, game.Total)),
                Total = game.Total,
                LastUnlock = achievements.Where(a => a != null && a.Unlocked).Select(a => a.UnlockedAt).DefaultIfEmpty(0).Max(),
            };
        }

        public static List<LibraryRow> Arrange(IEnumerable<LibraryRow> rows, string search, LibrarySort sort)
        {
            var wanted = (search ?? string.Empty).Trim();
            var kept = (rows ?? Enumerable.Empty<LibraryRow>())
                .Where(r => r != null && (wanted.Length == 0 || r.Name.IndexOf(wanted, StringComparison.CurrentCultureIgnoreCase) >= 0));
            var byName = StringComparer.CurrentCultureIgnoreCase;
            switch (sort)
            {
                case LibrarySort.Progress:
                    return kept.OrderByDescending(r => r.Percent).ThenByDescending(r => r.Unlocked).ThenBy(r => r.Name, byName).ToList();
                case LibrarySort.Name:
                    return kept.OrderBy(r => r.Name, byName).ToList();
                default:
                    return kept.OrderByDescending(r => r.LastUnlock).ThenBy(r => r.Name, byName).ToList();
            }
        }
    }
}
