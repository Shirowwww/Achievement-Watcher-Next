using System;

namespace AwNext.Playnite
{
    public enum RarityTier
    {
        Common,
        Uncommon,
        Rare,
        UltraRare,
    }

    /// <summary>
    /// Playnite Achievements' rarity rules (PercentRarityHelper, AchievementScoreCalculator), kept
    /// number for number so a theme's rank badges and trophy counts read the same as with that plugin.
    /// </summary>
    public static class Rarity
    {
        private static readonly double[] CurvePositions = { 0, 25, 50, 60, 65, 70, 75, 78, 80, 82, 85, 87.5, 90, 92, 94, 95, 96, 97.5, 99, 99.5, 99.9 };
        private static readonly double[] CurveScores = { 1, 5, 10, 16, 22, 32, 50, 70, 90, 110, 130, 145, 162, 178, 195, 210, 225, 255, 282, 292, 300 };
        private static readonly double[] CurveTangents = Tangents();

        /// <summary>An achievement without a global percentage counts as common, as there.</summary>
        public static RarityTier TierOf(double? percent)
        {
            if (!percent.HasValue)
            {
                return RarityTier.Common;
            }

            var p = percent.Value;
            return p <= 5 ? RarityTier.UltraRare : p <= 20 ? RarityTier.Rare : p <= 50 ? RarityTier.Uncommon : RarityTier.Common;
        }

        public static int CollectorValue(RarityTier tier) =>
            tier == RarityTier.UltraRare ? 180 : tier == RarityTier.Rare ? 90 : tier == RarityTier.Uncommon ? 30 : 15;

        public static int PrestigeValue(double? percent)
        {
            var known = percent ?? FallbackPercent(TierOf(percent));
            var raw = Curve(100 - Math.Max(0.1, Math.Min(100, known)));
            return Math.Max(1, Math.Min(300, (int)Math.Round(raw, MidpointRounding.AwayFromZero)));
        }

        private static double FallbackPercent(RarityTier tier) =>
            tier == RarityTier.UltraRare ? 2.5 : tier == RarityTier.Rare ? 12.5 : tier == RarityTier.Uncommon ? 35 : 75;

        // Monotone cubic Hermite through the knots, as EvaluatePrestigeCurve.
        private static double Curve(double position)
        {
            var last = CurvePositions.Length - 1;
            if (position <= CurvePositions[0])
            {
                return CurveScores[0];
            }

            if (position >= CurvePositions[last])
            {
                return CurveScores[last];
            }

            var i = 0;
            while (i < last - 1 && position > CurvePositions[i + 1])
            {
                i++;
            }

            var span = CurvePositions[i + 1] - CurvePositions[i];
            var t = (position - CurvePositions[i]) / span;
            var t2 = t * t;
            var t3 = t2 * t;
            return ((2 * t3) - (3 * t2) + 1) * CurveScores[i]
                + (t3 - (2 * t2) + t) * span * CurveTangents[i]
                + ((-2 * t3) + (3 * t2)) * CurveScores[i + 1]
                + (t3 - t2) * span * CurveTangents[i + 1];
        }

        private static double[] Tangents()
        {
            var n = CurvePositions.Length;
            var h = new double[n - 1];
            var s = new double[n - 1];
            for (var i = 0; i < n - 1; i++)
            {
                h[i] = CurvePositions[i + 1] - CurvePositions[i];
                s[i] = (CurveScores[i + 1] - CurveScores[i]) / h[i];
            }

            var m = new double[n];
            m[0] = EndTangent(h[0], h[1], s[0], s[1]);
            for (var i = 1; i < n - 1; i++)
            {
                var w1 = (2 * h[i]) + h[i - 1];
                var w2 = h[i] + (2 * h[i - 1]);
                m[i] = s[i - 1] * s[i] <= 0 ? 0 : (w1 + w2) / ((w1 / s[i - 1]) + (w2 / s[i]));
            }

            m[n - 1] = EndTangent(h[n - 2], h[n - 3], s[n - 2], s[n - 3]);
            return m;
        }

        private static double EndTangent(double h0, double h1, double s0, double s1)
        {
            var tangent = (((2 * h0) + h1) * s0 - (h0 * s1)) / (h0 + h1);
            if (Math.Sign(tangent) != Math.Sign(s0))
            {
                return 0;
            }

            return Math.Sign(s0) != Math.Sign(s1) && Math.Abs(tangent) > Math.Abs(3 * s0) ? 3 * s0 : tangent;
        }
    }

    public struct LevelResult
    {
        public int Level;
        public int DisplayLevel;
        public int Progress;
        public int Mastery;
        public string Rank;
    }

    /// <summary>
    /// Playnite Achievements' level ladder (AchievementLevelCalculator): each level costs a little more
    /// than the last, every ten levels is a rank from Bronze5 to Master1, and the modern ladder starts
    /// over after level 250 (a mastery) while the level number keeps counting.
    /// </summary>
    public sealed class LevelCurve
    {
        private const int LevelsPerRank = 10;
        private static readonly string[] Ranks =
        {
            "Bronze5", "Bronze4", "Bronze3", "Bronze2", "Bronze1", "Silver5", "Silver4", "Silver3", "Silver2", "Silver1",
            "Gold5", "Gold4", "Gold3", "Gold2", "Gold1", "Plat5", "Plat4", "Plat3", "Plat2", "Plat1",
            "Master5", "Master4", "Master3", "Master2", "Master1",
        };

        /// <summary>Collector and Prestige scores.</summary>
        public static readonly LevelCurve Modern = new LevelCurve(100, 40, 98, 0.5, 250, true);

        /// <summary>The trophy score of the GS* and Level bindings: each level costs 100 points more than the last, no cap.</summary>
        public static readonly LevelCurve Legacy = new LevelCurve(100, 100, int.MaxValue, 1, int.MaxValue, false);

        private readonly int initialSize;
        private readonly int growth;
        private readonly int easeStart;
        private readonly double easeMultiplier;
        private readonly int maxLevel;
        private readonly bool repeats;
        private readonly int cycleLength;

        private LevelCurve(int initialSize, int growth, int easeStart, double easeMultiplier, int maxLevel, bool repeats)
        {
            this.initialSize = initialSize;
            this.growth = growth;
            this.easeStart = easeStart;
            this.easeMultiplier = easeMultiplier;
            this.maxLevel = maxLevel;
            this.repeats = repeats;
            cycleLength = repeats ? Math.Max(1, RangeOf(maxLevel).Start - 1) : 0;
        }

        public LevelResult Calculate(int score)
        {
            var safe = Math.Max(0, score);
            if (!repeats)
            {
                return Pass(safe);
            }

            var mastery = safe <= 0 ? 0 : (safe - 1) / cycleLength;
            var result = Pass((int)(safe - ((long)mastery * cycleLength)));
            var shift = (long)mastery * maxLevel;
            result.Mastery = mastery;
            result.Level = ClampToInt(result.Level + shift);
            result.DisplayLevel = ClampToInt(result.DisplayLevel + shift);
            return result;
        }

        private LevelResult Pass(int score)
        {
            var range = Find(score);
            var atMax = range.Level >= maxLevel;
            var progress = (double)(score - range.Start) / Math.Max(1, range.End - range.Start + 1);
            return new LevelResult
            {
                Level = range.Level,
                DisplayLevel = maxLevel == int.MaxValue ? range.Level + 1 : Math.Min(maxLevel, range.Level),
                Progress = atMax ? 100 : Math.Max(0, Math.Min(100, (int)(progress * 100))),
                Rank = Ranks[Math.Min(Ranks.Length - 1, Math.Min(maxLevel, range.Level) / LevelsPerRank)],
            };
        }

        private struct Range
        {
            public int Level;
            public int Start;
            public int End;
            public int Size;
        }

        private Range FirstRange() => new Range { Level = 0, Start = 1, End = initialSize, Size = initialSize };

        private Range Find(int score)
        {
            var range = FirstRange();
            while (score > range.End && range.End < int.MaxValue && range.Level < maxLevel)
            {
                range = Next(range);
            }

            return range;
        }

        private Range RangeOf(int level)
        {
            var range = FirstRange();
            while (range.Level < level && range.End < int.MaxValue)
            {
                range = Next(range);
            }

            return range;
        }

        private Range Next(Range current)
        {
            var step = current.Level < easeStart ? growth : Math.Max(1, (int)Math.Round(growth * easeMultiplier, MidpointRounding.AwayFromZero));
            var size = ClampToInt((long)current.Size + step);
            var start = current.End == int.MaxValue ? int.MaxValue : current.End + 1;
            return new Range { Level = ClampToInt((long)current.Level + 1), Start = start, End = ClampToInt((long)start + size - 1), Size = size };
        }

        private static int ClampToInt(long value) => value > int.MaxValue ? int.MaxValue : (int)Math.Max(0, value);
    }
}
