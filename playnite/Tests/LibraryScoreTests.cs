using System;
using System.Collections.Generic;
using System.Linq;
using AwNext.Playnite;
using Xunit;

namespace AwNext.Playnite.Tests
{
    /// <summary>
    /// The library figures against Playnite Achievements' own numbers (AchievementLevelCalculator,
    /// AchievementScoreCalculator): the same score must give the same level and the same rank name,
    /// since themes key their rank pictures on that name.
    /// </summary>
    public class LibraryScoreTests
    {
        [Theory]
        [InlineData(0, 0, 0, "Bronze5")]
        [InlineData(100, 0, 99, "Bronze5")]
        [InlineData(101, 1, 0, "Bronze5")]
        [InlineData(240, 1, 99, "Bronze5")]
        [InlineData(241, 2, 0, "Bronze5")]
        [InlineData(2800, 9, 99, "Bronze5")]
        [InlineData(2801, 10, 0, "Bronze4")]
        public void ModernLadder_StartsAt100Points_AndGrowsBy40(int score, int level, int progress, string rank)
        {
            var result = LevelCurve.Modern.Calculate(score);

            Assert.Equal(level, result.Level);
            Assert.Equal(progress, result.Progress);
            Assert.Equal(rank, result.Rank);
        }

        [Fact]
        public void ModernLadder_AfterLevel250_StartsOverAtBronze5_AndKeepsCounting()
        {
            // Sizes grow by 40 up to level 98, then by 20: level 250 starts at 1,040,481 points.
            var lastOfPass = LevelCurve.Modern.Calculate(1040480);
            var mastery = LevelCurve.Modern.Calculate(1040481);

            Assert.Equal(249, lastOfPass.Level);
            Assert.Equal("Master1", lastOfPass.Rank);
            Assert.Equal(0, lastOfPass.Mastery);
            Assert.Equal(250, mastery.Level);
            Assert.Equal(250, mastery.DisplayLevel);
            Assert.Equal("Bronze5", mastery.Rank);
            Assert.Equal(1, mastery.Mastery);
        }

        [Theory]
        [InlineData(1000, 3, 99, "Bronze5")]
        [InlineData(1001, 4, 0, "Bronze5")]
        [InlineData(5500, 9, 99, "Bronze5")]
        [InlineData(5501, 10, 0, "Bronze4")]
        [InlineData(3137501, 250, 0, "Master1")]
        public void LegacyLadder_Costs100MorePointsEachLevel_WithNoCap(int score, int level, int progress, string rank)
        {
            var result = LevelCurve.Legacy.Calculate(score);

            Assert.Equal(level, result.Level);
            Assert.Equal(progress, result.Progress);
            Assert.Equal(rank, result.Rank);
        }

        [Theory]
        [InlineData(null, RarityTier.Common)]
        [InlineData(50.1, RarityTier.Common)]
        [InlineData(50.0, RarityTier.Uncommon)]
        [InlineData(20.0, RarityTier.Rare)]
        [InlineData(5.0, RarityTier.UltraRare)]
        public void RarityTiers_UsePlayniteAchievementsThresholds(double? percent, RarityTier tier)
        {
            Assert.Equal(tier, Rarity.TierOf(percent));
        }

        [Theory]
        [InlineData(100.0, 1)]
        [InlineData(75.0, 5)]
        [InlineData(null, 5)]
        [InlineData(50.0, 10)]
        [InlineData(25.0, 50)]
        [InlineData(0.1, 300)]
        [InlineData(0.0, 300)]
        public void PrestigeValue_FollowsTheCurve_AtItsKnots(double? percent, int value)
        {
            Assert.Equal(value, Rarity.PrestigeValue(percent));
        }

        private static BridgeAchievement Ach(double? rarity, bool unlocked) =>
            new BridgeAchievement { Id = Guid.NewGuid().ToString(), Unlocked = unlocked, Rarity = rarity, UnlockedAt = unlocked ? 1700000000 : 0 };

        private static BridgeReply Game(params BridgeAchievement[] list) =>
            new BridgeReply { Found = true, Game = new BridgeGame { Id = "1", Total = list.Length, Unlocked = list.Count(a => a.Unlocked), Achievements = list.ToList() } };

        [Fact]
        public void Library_SplitsUnlocksIntoTrophies_AndCountsCompletedGamesAsPlatinum()
        {
            var tally = new LibraryTally();
            tally.Record(Guid.NewGuid(), false, Game(Ach(3, true), Ach(15, true), Ach(40, true), Ach(80, true)));
            tally.Record(Guid.NewGuid(), false, Game(Ach(80, true), Ach(null, false)));

            var score = tally.Score();

            Assert.Equal(1, score.PlatinumTrophies);
            Assert.Equal(2, score.GoldTrophies);
            Assert.Equal(1, score.SilverTrophies);
            Assert.Equal(2, score.BronzeTrophies);
            Assert.Equal(6, score.TotalTrophies);
            Assert.Equal(300 + 180 + 30 + 30, score.Score);
            Assert.Equal(180 + 90 + 30 + 15 + 15, score.CollectorScore);
            Assert.Equal(3, score.TotalCommon.Total);
            Assert.Equal(2, score.TotalCommon.Unlocked);
            Assert.Equal(6, score.TotalOverall.Total);
            Assert.Equal("1", score.GSPlat);
            Assert.Equal("2", score.GSLevel);
            Assert.Equal("Bronze5", score.GSRank);
            Assert.Equal(2, score.CollectorLevel);
        }

        [Fact]
        public void EmptyLibrary_ReadsZeroAndBronze5_AsPlayniteAchievementsDoes()
        {
            var score = new LibraryTally().Score();

            Assert.Equal("0", score.GSPlat);
            Assert.Equal("0", score.GSScore);
            Assert.Equal("Bronze5", score.GSRank);
            Assert.Equal("Bronze5", score.CollectorRank);
            Assert.Equal(0, score.CollectorLevel);
        }

        [Fact]
        public void Record_SaysWhetherTheLibraryChanged_SoSameAnswersSumNothing()
        {
            var tally = new LibraryTally();
            var id = Guid.NewGuid();

            Assert.True(tally.Record(id, false, Game(Ach(80, true))));
            Assert.False(tally.Record(id, false, Game(Ach(80, true))));
            Assert.False(tally.Record(id, false, null));
            Assert.False(tally.Record(id, false, Game(Ach(80, false)), onlyIfNew: true));
            Assert.True(tally.Record(id, false, Game(Ach(80, false))));
            Assert.True(tally.Record(id, true, Game(Ach(80, false))));
            Assert.Equal(0, tally.Score().TotalOverall.Total);
        }

        [Fact]
        public void ThemeData_ShowsTheSelectedGamesRarityTiers_AndKeepsTheLibraryAcrossSelections()
        {
            var data = new ThemeData();
            var library = new LibraryTally();
            library.Record(Guid.NewGuid(), false, Game(Ach(3, true)));
            data.ShowLibrary(library.Score());

            data.Show(Game(Ach(3, true), Ach(4, false), Ach(60, true)));
            Assert.Equal(1, data.UltraRare.Unlocked);
            Assert.Equal(2, data.UltraRare.Total);
            Assert.Equal(1, data.Common.Total);

            data.Show(null);
            Assert.Equal(0, data.UltraRare.Total);
            Assert.Equal(1, data.Library.PlatinumTrophies);
        }
    }
}
