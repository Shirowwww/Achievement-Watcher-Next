using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Media;
using AwNext.Playnite;
using Xunit;

namespace AwNext.Playnite.Tests
{
    /// <summary>The figures behind the SuccessStory-shaped elements and the sidebar view.</summary>
    public class ThemeElementsTests
    {
        private static readonly DateTime Monday = new DateTime(2026, 11, 2, 21, 30, 0);

        [Fact]
        public void Chart_CountsUnlocksPerDay_OverAtLeastAWeekEndingOnTheLastUnlock()
        {
            var days = UnlockChart.Days(new[] { Monday, Monday.AddHours(1), Monday.AddDays(2) });

            Assert.Equal(UnlockChart.MinDays, days.Count);
            Assert.Equal(Monday.Date.AddDays(2), days.Last().Day);
            Assert.Equal(new[] { 0, 0, 0, 0, 2, 0, 1 }, days.Select(d => d.Count));
        }

        [Fact]
        public void Chart_OfALongSpan_KeepsTheLast30DaysOfActivity()
        {
            var days = UnlockChart.Days(new[] { Monday.AddDays(-200), Monday.AddDays(-10), Monday });

            Assert.Equal(UnlockChart.MaxDays, days.Count);
            Assert.Equal(Monday.Date.AddDays(-29), days[0].Day);
            Assert.Equal(2, days.Sum(d => d.Count));
        }

        [Fact]
        public void Chart_WithoutDatedUnlocks_HasNothingToDraw()
        {
            var items = new[] { new AchievementItem { Unlocked = true, UnlockedAt = 0 }, new AchievementItem { Unlocked = false } };

            Assert.Empty(UnlockChart.Days(items));
        }

        [Theory]
        [InlineData(5, 300, 5)]
        [InlineData(10, 440, 10)]
        [InlineData(20, 440, 9)]
        [InlineData(20, 30, 0)]
        [InlineData(20, 0, 0)]
        public void CompactRow_ShowsWhatFits_AndLeavesRoomForThePlusN(int count, double width, int shown)
        {
            Assert.Equal(shown, CompactRow.Shown(count, width, 44, 44));
        }

        [Fact]
        public void UserStats_NameTheRarestAndTheLastUnlock()
        {
            var items = new List<AchievementItem>
            {
                new AchievementItem { Name = "Common", Unlocked = true, UnlockedAt = 300, Rarity = 60 },
                new AchievementItem { Name = "Rare", Unlocked = true, UnlockedAt = 100, Rarity = 2.5 },
                new AchievementItem { Name = "Rarer but locked", Unlocked = false, Rarity = 0.1 },
            };

            var stats = UserStats.From(items);

            Assert.Equal(2, stats.Unlocked);
            Assert.Equal(1, stats.Locked);
            Assert.Equal("Rare", stats.Rarest.Name);
            Assert.Equal("Common", stats.Last.Name);
        }

        [Fact]
        public void Rarity_ReachesTheItem_ForTheStatsTable()
        {
            var items = AchievementsViewModel.Order(new[] { new BridgeAchievement { Name = "A", Unlocked = true, Rarity = 4.2 } }, CultureInfo.InvariantCulture);

            Assert.Equal(4.2, items[0].Rarity);
        }

        [Fact]
        public async Task LockedOnlyPanel_FetchesTheLockedPictures_AndATextPanelNone()
        {
            var items = new[] { "u1", "l1", "u2", "l2" }.Select(url => new AchievementItem { IconUrl = url, Unlocked = url[0] == 'u' }).ToList();
            var asked = new List<string>();
            var locked = new AchievementsViewModel { Items = items, IconLimit = 1, IconFilter = item => !item.Unlocked };
            var text = new AchievementsViewModel { Items = items, IconLimit = AchievementsViewModel.NoIcons };

            await locked.LoadIconsAsync(null, (url, login) => { lock (asked) { asked.Add(url); } return Task.FromResult<object>(url); });
            await text.LoadIconsAsync(null, (url, login) => { lock (asked) { asked.Add(url); } return Task.FromResult<object>(url); });

            Assert.Equal(new[] { "l1" }, asked);
        }

        [Fact]
        public void TrophyGlyph_IsAValidShape()
        {
            Assert.False(Geometry.Parse(Views.Look.TrophyData).Bounds.IsEmpty);
        }

        private static BridgeReply Reply(int unlocked, int total, params long[] unlockedAt) => new BridgeReply
        {
            Found = true,
            Game = new BridgeGame { Unlocked = unlocked, Total = total, Achievements = unlockedAt.Select(at => new BridgeAchievement { Unlocked = true, UnlockedAt = at }).ToList() },
        };

        [Fact]
        public void Sidebar_SkipsHiddenGames_AndGamesWithoutAchievements()
        {
            Assert.Null(LibraryOverview.Row(Guid.NewGuid(), "Hidden", true, null, Reply(1, 10)));
            Assert.Null(LibraryOverview.Row(Guid.NewGuid(), "Empty", false, null, Reply(0, 0)));
            Assert.Null(LibraryOverview.Row(Guid.NewGuid(), "Unknown", false, null, new BridgeReply { Found = false }));
            Assert.Null(LibraryOverview.Row(Guid.NewGuid(), "No library", false, null, null));

            var row = LibraryOverview.Row(Guid.NewGuid(), "Game", false, null, Reply(2, 8, 100, 500));
            Assert.Equal(500, row.LastUnlock);
            Assert.Equal(25, row.Percent);
        }

        private static List<LibraryRow> Rows() => new List<LibraryRow>
        {
            new LibraryRow { Name = "beta", Unlocked = 5, Total = 10, LastUnlock = 300 },
            new LibraryRow { Name = "Alpha", Unlocked = 9, Total = 10, LastUnlock = 100 },
            new LibraryRow { Name = "Gamma", Unlocked = 0, Total = 4, LastUnlock = 0 },
        };

        [Theory]
        [InlineData(LibrarySort.RecentUnlock, "beta,Alpha,Gamma")]
        [InlineData(LibrarySort.Progress, "Alpha,beta,Gamma")]
        [InlineData(LibrarySort.Name, "Alpha,beta,Gamma")]
        public void Sidebar_SortsByRecentUnlockProgressOrName(LibrarySort sort, string expected)
        {
            Assert.Equal(expected, string.Join(",", LibraryOverview.Arrange(Rows(), "", sort).Select(r => r.Name)));
        }

        [Fact]
        public void Sidebar_SearchMatchesAnyPartOfTheName_WhateverTheCase()
        {
            Assert.Equal(new[] { "Gamma" }, LibraryOverview.Arrange(Rows(), "  AMM ", LibrarySort.Name).Select(r => r.Name));
            Assert.Equal(3, LibraryOverview.Arrange(Rows(), "", LibrarySort.Name).Count);
        }
    }
}
