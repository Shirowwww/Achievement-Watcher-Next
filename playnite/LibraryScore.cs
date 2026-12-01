using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace AwNext.Playnite
{
    /// <summary>Unlocked and total achievements of one rarity tier, as Path=Rare.Unlocked reads them.</summary>
    public sealed class RarityCount
    {
        public static readonly RarityCount None = new RarityCount(0, 0);

        public RarityCount(int unlocked, int total)
        {
            Unlocked = Math.Max(0, unlocked);
            Total = Math.Max(Unlocked, total);
        }

        public int Unlocked { get; }
        public int Total { get; }
        public int Locked => Total - Unlocked;
    }

    /// <summary>One game's achievements reduced to what the library totals need.</summary>
    public sealed class GameTally
    {
        private static readonly int TierCount = Enum.GetValues(typeof(RarityTier)).Length;
        private readonly int[] unlocked = new int[TierCount];
        private readonly int[] total = new int[TierCount];

        public int CollectorScore { get; private set; }
        public int PrestigeScore { get; private set; }

        /// <summary>Every achievement unlocked: the game's platinum trophy.</summary>
        public bool Completed { get; private set; }

        public int UnlockedCount { get; private set; }
        public int AchievementCount { get; private set; }

        /// <summary>The newest unlock, in Unix seconds; 0 when no unlock carries a date.</summary>
        public long LastUnlock { get; private set; }

        public RarityCount Of(RarityTier tier) => new RarityCount(unlocked[(int)tier], total[(int)tier]);

        /// <summary>Null for a game with no achievement.</summary>
        public static GameTally From(BridgeGame game)
        {
            var list = (game?.Achievements ?? new List<BridgeAchievement>()).Where(a => a != null).ToList();
            if (list.Count == 0)
            {
                return null;
            }

            var tally = new GameTally
            {
                Completed = list.All(a => a.Unlocked),
                UnlockedCount = list.Count(a => a.Unlocked),
                AchievementCount = list.Count,
                LastUnlock = list.Where(a => a.Unlocked).Select(a => a.UnlockedAt).DefaultIfEmpty(0).Max(),
            };
            foreach (var achievement in list)
            {
                var tier = Rarity.TierOf(achievement.Rarity);
                tally.total[(int)tier]++;
                if (achievement.Unlocked)
                {
                    tally.unlocked[(int)tier]++;
                    tally.CollectorScore = AddClamped(tally.CollectorScore, Rarity.CollectorValue(tier));
                    tally.PrestigeScore = AddClamped(tally.PrestigeScore, Rarity.PrestigeValue(achievement.Rarity));
                }
            }

            return tally;
        }

        public bool SameAs(GameTally other) =>
            other != null && Completed == other.Completed && LastUnlock == other.LastUnlock && CollectorScore == other.CollectorScore && PrestigeScore == other.PrestigeScore
            && unlocked.SequenceEqual(other.unlocked) && total.SequenceEqual(other.total);

        internal static int AddClamped(int a, int b) => (int)Math.Min(int.MaxValue, (long)a + Math.Max(0, b));
    }

    /// <summary>
    /// The library-wide figures Playnite Achievements gives themes (LibraryRuntimeStateBuilder), under
    /// the same names: the Collector and Prestige ladders, and the trophy split of its legacy view,
    /// where a completed game is a platinum and an unlock is gold (rare or ultra rare), silver
    /// (uncommon) or bronze (common).
    /// </summary>
    public sealed class LibraryScore
    {
        public static readonly LibraryScore Empty = From(Enumerable.Empty<GameTally>());

        public RarityCount TotalCommon { get; private set; }
        public RarityCount TotalUncommon { get; private set; }
        public RarityCount TotalRare { get; private set; }
        public RarityCount TotalUltraRare { get; private set; }
        public RarityCount TotalRareAndUltraRare { get; private set; }
        public RarityCount TotalOverall { get; private set; }

        public int CollectorScore { get; private set; }
        public int CollectorLevel { get; private set; }
        public double CollectorLevelProgress { get; private set; }
        public string CollectorRank { get; private set; }
        public int CollectorMastery { get; private set; }
        public int PrestigeScore { get; private set; }
        public int PrestigeLevel { get; private set; }
        public double PrestigeLevelProgress { get; private set; }
        public string PrestigeRank { get; private set; }
        public int PrestigeMastery { get; private set; }

        public int PlatinumTrophies { get; private set; }
        public int GoldTrophies { get; private set; }
        public int SilverTrophies { get; private set; }
        public int BronzeTrophies { get; private set; }
        public int TotalTrophies => PlatinumTrophies + GoldTrophies + SilverTrophies + BronzeTrophies;
        public int Score { get; private set; }
        public int Level { get; private set; }
        public double LevelProgress { get; private set; }
        public string Rank { get; private set; }

        // The legacy GS* names are text, and read "0" and Bronze5 while there is no trophy at all.
        public string GSTotal => Text(TotalTrophies);
        public string GSPlat => Text(PlatinumTrophies);
        public string GS90 => Text(GoldTrophies);
        public string GS30 => Text(SilverTrophies);
        public string GS15 => Text(BronzeTrophies);
        public string GSScore => TotalTrophies > 0 ? Score.ToString("N0", CultureInfo.CurrentCulture) : "0";
        public string GSLevel => Text(Level);
        public double GSLevelProgress => TotalTrophies > 0 ? LevelProgress : 0;
        public string GSRank => TotalTrophies > 0 ? Rank : "Bronze5";

        private string Text(int value) => TotalTrophies > 0 ? value.ToString(CultureInfo.CurrentCulture) : "0";

        public static LibraryScore From(IEnumerable<GameTally> games)
        {
            var list = (games ?? Enumerable.Empty<GameTally>()).Where(g => g != null).ToList();
            Func<RarityTier, RarityCount> sum = tier => new RarityCount(list.Sum(g => g.Of(tier).Unlocked), list.Sum(g => g.Of(tier).Total));
            var score = new LibraryScore
            {
                TotalCommon = sum(RarityTier.Common),
                TotalUncommon = sum(RarityTier.Uncommon),
                TotalRare = sum(RarityTier.Rare),
                TotalUltraRare = sum(RarityTier.UltraRare),
                CollectorScore = list.Aggregate(0, (n, g) => GameTally.AddClamped(n, g.CollectorScore)),
                PrestigeScore = list.Aggregate(0, (n, g) => GameTally.AddClamped(n, g.PrestigeScore)),
                PlatinumTrophies = list.Count(g => g.Completed),
            };
            score.TotalRareAndUltraRare = Add(score.TotalRare, score.TotalUltraRare);
            score.TotalOverall = Add(Add(score.TotalCommon, score.TotalUncommon), score.TotalRareAndUltraRare);
            score.GoldTrophies = score.TotalRareAndUltraRare.Unlocked;
            score.SilverTrophies = score.TotalUncommon.Unlocked;
            score.BronzeTrophies = score.TotalCommon.Unlocked;
            score.Ladders();
            return score;
        }

        private void Ladders()
        {
            var collector = LevelCurve.Modern.Calculate(CollectorScore);
            CollectorLevel = collector.DisplayLevel > 0 ? collector.DisplayLevel : collector.Level;
            CollectorLevelProgress = collector.Progress;
            CollectorRank = collector.Rank;
            CollectorMastery = collector.Mastery;

            var prestige = LevelCurve.Modern.Calculate(PrestigeScore);
            PrestigeLevel = prestige.DisplayLevel > 0 ? prestige.DisplayLevel : prestige.Level;
            PrestigeLevelProgress = prestige.Progress;
            PrestigeRank = prestige.Rank;
            PrestigeMastery = prestige.Mastery;

            Score = LegacyScore(PlatinumTrophies, GoldTrophies, SilverTrophies, BronzeTrophies);
            var legacy = LevelCurve.Legacy.Calculate(Score);
            Level = legacy.Level;
            LevelProgress = legacy.Progress;
            Rank = legacy.Rank;
        }

        public static int LegacyScore(int platinum, int gold, int silver, int bronze) =>
            (int)Math.Min(int.MaxValue, (300L * platinum) + (90L * gold) + (30L * silver) + (15L * bronze));

        private static RarityCount Add(RarityCount a, RarityCount b) => new RarityCount(a.Unlocked + b.Unlocked, a.Total + b.Total);
    }

    /// <summary>
    /// The last answer kept for every Playnite game, so the library figures are summed from memory
    /// when one game changes instead of asking AW Next about the whole library again.
    /// </summary>
    public sealed class LibraryTally
    {
        private readonly ConcurrentDictionary<Guid, GameTally> games = new ConcurrentDictionary<Guid, GameTally>();

        /// <summary>Keeps the answer; true when it changed the library. A failed question (null) changes nothing.</summary>
        public bool Record(Guid gameId, bool hidden, BridgeReply reply, bool onlyIfNew = false)
        {
            if (reply == null)
            {
                return false;
            }

            var tally = hidden || !reply.Found ? null : GameTally.From(reply.Game);
            if (onlyIfNew)
            {
                // One step, so a live answer landing meanwhile is never replaced by the older saved one.
                return tally != null && games.TryAdd(gameId, tally);
            }

            if (tally == null)
            {
                return games.TryRemove(gameId, out _);
            }

            var changed = !games.TryGetValue(gameId, out var known) || !known.SameAs(tally);
            games[gameId] = tally;
            return changed;
        }

        public LibraryScore Score() => LibraryScore.From(games.Values);

        /// <summary>Every game kept, for the library lists themes draw.</summary>
        public List<KeyValuePair<Guid, GameTally>> Games() => games.ToList();
    }
}
