using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using AwNext.Playnite;
using Xunit;

namespace AwNext.Playnite.Tests
{
    public class ThemeListsTests
    {
        private static BridgeAchievement Ach(string name, bool unlocked, long at = 0, double? rarity = null, bool hidden = false) =>
            new BridgeAchievement { Id = name, Name = name, Description = name + " text", Icon = "http://127.0.0.1:8082/bridge/icon/" + name, Unlocked = unlocked, UnlockedAt = at, Rarity = rarity, Hidden = hidden };

        private static BridgeReply Game(params BridgeAchievement[] achievements) =>
            new BridgeReply
            {
                Found = true,
                Game = new BridgeGame { Id = "g", Name = "Game", Total = achievements.Length, Unlocked = achievements.Count(a => a.Unlocked), Achievements = achievements.ToList() },
            };

        private static ThemeData Shown()
        {
            var data = new ThemeData();
            data.Show(Game(
                Ach("Old", true, 1000, 60),
                Ach("New", true, 5000, 3),
                Ach("Locked rare", false, 0, 10),
                Ach("Locked common", false, 0, 80, hidden: true)));
            return data;
        }

        private static string[] Names(IEnumerable<ThemeAchievement> items) => items.Select(a => a.Name).ToArray();

        [Fact]
        public void SelectedGame_ListsItsAchievements_NewestUnlockFirstThenLocked()
        {
            var data = Shown();

            Assert.Equal(new[] { "New", "Old", "Locked rare", "Locked common" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void Achievement_CarriesTheItemNamesThemesBind()
        {
            var item = Shown().DynamicAchievements.First();

            Assert.True(item.IsUnlock);
            Assert.False(item.IsHidden);
            Assert.Equal(RarityTier.UltraRare, item.Rarity);
            Assert.Equal(3.ToString("0.#", CultureInfo.CurrentCulture) + "%", item.RarityText);
            Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(5000).UtcDateTime.ToLocalTime(), item.DateUnlocked);
            Assert.Null(item.Points);
            Assert.Null(item.ScaledPoints);
            Assert.Equal(180, item.CollectionScore);
        }

        [Fact]
        public void LockedAchievement_HasNoUnlockDate_AndHiddenOnesKeepTheirTextForTheThemeToCover()
        {
            var hidden = Shown().DynamicAchievements.Last();

            Assert.Null(hidden.DateUnlocked);
            Assert.True(hidden.IsHidden);
            Assert.Equal("Locked common", hidden.Name);
        }

        [Fact]
        public void AchievementWithoutPercent_ShowsItsTierAsRarityText()
        {
            var data = new ThemeData();
            data.Show(Game(Ach("A", true, 10)));

            Assert.Equal("Common", data.DynamicAchievements[0].RarityText);
        }

        [Fact]
        public void FilterKey_SetByTheTheme_NarrowsTheList()
        {
            var data = Shown();

            data.DynamicAchievementsFilterKey = "Locked";

            Assert.Equal(new[] { "Locked rare", "Locked common" }, Names(data.DynamicAchievements));
            Assert.Equal("Locked", data.DynamicAchievementsFilterLabel);
        }

        [Fact]
        public void FilterExpression_OrsOneGroup_AndAndsTheGroups()
        {
            var data = Shown();

            data.DynamicAchievementsFilterKey = "Unlocked+UltraRare+Common";

            Assert.Equal(new[] { "New", "Old" }, Names(data.DynamicAchievements));

            data.DynamicAchievementsFilterKey = "Locked+Rare";
            Assert.Equal(new[] { "Locked rare" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void EmptyKey_FromAComboBoxSwappingItsList_KeepsTheChoice()
        {
            var data = Shown();
            data.DynamicAchievementsFilterKey = "Locked";

            data.DynamicAchievementsFilterKey = null;
            data.DynamicAchievementsFilterKey = " ";

            Assert.Equal("Locked", data.DynamicAchievementsFilterKey);
            Assert.Equal(2, data.DynamicAchievements.Count);
        }

        [Fact]
        public void KeysMatchInAnyCase_AndKeepTheirOwnSpelling()
        {
            var data = Shown();

            data.DynamicAchievementsFilterKey = "unlocked";

            Assert.Equal("Unlocked", data.DynamicAchievementsFilterKey);
            Assert.Equal(2, data.DynamicAchievements.Count);
        }

        [Fact]
        public void NotesAndTrophyFilters_MatchNothing_AsAwNextHasNone()
        {
            var data = Shown();

            data.DynamicAchievementsFilterKey = "Gold";

            Assert.Empty(data.DynamicAchievements);
        }

        [Fact]
        public void RaritySort_Ascending_PutsTheRarestFirst()
        {
            var data = Shown();

            data.DynamicAchievementsSortKey = "Rarity";
            data.DynamicAchievementsSortDirectionKey = "Ascending";

            Assert.Equal(new[] { "New", "Locked rare", "Old", "Locked common" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void UnlockTimeSort_Ascending_KeepsUnlockedFirst_OldestOnTop()
        {
            var data = Shown();

            data.DynamicAchievementsSortDirectionKey = "Ascending";

            Assert.Equal(new[] { "Old", "New", "Locked rare", "Locked common" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void NameSort_OrdersByName()
        {
            var data = Shown();

            data.DynamicAchievementsSortKey = "Name";
            data.DynamicAchievementsSortDirectionKey = "Ascending";

            Assert.Equal(new[] { "Locked common", "Locked rare", "New", "Old" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void ChangingAKey_TellsWpfTheListChanged()
        {
            var data = Shown();
            var changed = new List<string>();
            data.PropertyChanged += (s, e) => changed.Add(e.PropertyName);

            data.DynamicAchievementsSortKey = "Status";

            Assert.Contains("DynamicAchievements", changed);
            Assert.Contains("DynamicAchievementsSortKey", changed);
            Assert.Contains("DynamicAchievementsSortLabel", changed);
        }

        [Fact]
        public void Options_HaveKeyAndLabel_AndATheme_sOwnKeyGetsAnOption()
        {
            var data = Shown();
            Assert.Equal(new[] { "Descending", "Ascending" }, data.DynamicAchievementsSortDirectionOptions.Select(o => o.Key));
            Assert.Contains(data.DynamicAchievementsFilterOptions, o => o.Key == "InProgress" && o.Label == "In progress");

            data.DynamicAchievementsSortKey = "Points";

            Assert.Contains(data.DynamicAchievementsSortOptions, o => o.Key == "Points");
            Assert.Equal(new[] { "New", "Old", "Locked rare", "Locked common" }, Names(data.DynamicAchievements));
        }

        [Fact]
        public void CategoryLabels_AreAllAndDefault_AndAnyOtherLabelIsEmpty()
        {
            var data = Shown();
            Assert.Equal(new[] { "All", "Default" }, data.DynamicAchievementCategoryLabelFilterOptions.Select(o => o.Key));
            Assert.Equal(4, data.DynamicAchievementCategoryLabelFilterOptions[1].Count);

            data.DynamicAchievementsCategoryLabelFilterKey = "Default";
            Assert.Equal(4, data.DynamicAchievements.Count);

            data.DynamicAchievementsCategoryLabelFilterKey = "DLC";
            Assert.Empty(data.DynamicAchievements);
        }

        [Fact]
        public void CategorySummaries_StayEmpty_AsForASingleCategoryGame()
        {
            var data = Shown();

            data.DynamicCategorySummariesFilterKey = "Completed";

            Assert.Empty(data.DynamicCategorySummaries);
            Assert.False(data.HasCategorySummaries);
            Assert.Equal("Completed", data.DynamicCategorySummariesFilterKey);
        }

        [Fact]
        public void AnotherGameOrNone_ReplacesTheList()
        {
            var data = Shown();

            data.Show(null);

            Assert.Empty(data.DynamicAchievements);
            Assert.Empty(data.DynamicAchievementCategoryLabelFilterOptions);
        }

        [Fact]
        public void CommandsWithNothingWired_DoNothing()
        {
            var data = new ThemeData();

            data.SingleGameRefreshCommand.Execute(null);
            data.FullRefreshCommand.Execute(null);
            data.OpenManageAchievementsWindow.Execute(null);
        }

        [Fact]
        public async System.Threading.Tasks.Task PicturesLoad_IntoTheItems_UntilAnotherGameIsShown()
        {
            var data = Shown();
            var items = data.GameAchievements;

            await ThemeAchievement.LoadIconsAsync(items, () => true, url => System.Threading.Tasks.Task.FromResult<object>("img:" + url));

            Assert.Equal("img:http://127.0.0.1:8082/bridge/icon/New", items[0].Icon);

            var stale = Shown().GameAchievements;
            await ThemeAchievement.LoadIconsAsync(stale, () => false, url => System.Threading.Tasks.Task.FromResult<object>("x"));
            Assert.All(stale, a => Assert.Null(a.Icon));
        }

        // Library lists.
        private static int opened;

        private static ThemeGameSummary Card(string name, string provider, int unlocked, int total, long lastUnlock, DateTime? played = null)
        {
            var achievements = Enumerable.Range(0, total).Select(i => Ach(name + i, i < unlocked, i < unlocked ? lastUnlock - i : 0, 40)).ToList();
            var tally = GameTally.From(new BridgeGame { Achievements = achievements });
            var facts = new LibraryGame { Id = Guid.NewGuid(), Name = name, Platform = provider ?? "PC", ProviderKey = provider, LastPlayed = played, Tally = tally };
            return new ThemeGameSummary(facts, new global::Playnite.SDK.RelayCommand(() => opened++));
        }

        private static ThemeData Library()
        {
            var data = new ThemeData();
            data.ShowLibraryGames(new[]
            {
                Card("Bravo", "Steam", 10, 10, 3000),
                Card("Alpha", "GOG", 1, 4, 9000, DateTime.Now),
                Card("Charlie", null, 0, 5, 0),
                Card("Delta", "Steam", 2, 4, 6000),
            });
            return data;
        }

        private static string[] Names(IEnumerable<ThemeGameSummary> items) => items.Select(g => g.Name).ToArray();

        [Fact]
        public void GameCard_CarriesTheItemNamesThemesBind()
        {
            var card = Card("Bravo", "Steam", 10, 10, 3000);

            Assert.True(card.IsCompleted);
            Assert.Equal(100, card.Progress);
            Assert.Equal(10, card.UnlockedCount);
            Assert.Equal(10, card.AchievementCount);
            Assert.Equal(10, card.Uncommon.Unlocked);
            Assert.Equal(10, card.SilverCount);
            Assert.Equal("Steam", card.ProviderName);
            Assert.Null(card.CoverImagePath);
            Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(3000).LocalDateTime, card.LatestUnlocked);

            card.OpenAchievementWindow.Execute(null);
            Assert.True(opened > 0);
        }

        [Fact]
        public void GameWithoutUnlock_HasTheMinimumDate_AsThere()
        {
            Assert.Equal(DateTime.MinValue, Card("C", null, 0, 3, 0).LastUnlockDate);
        }

        [Fact]
        public void Library_FillsTheFixedLists()
        {
            var data = Library();

            Assert.Equal(new[] { "Alpha", "Delta", "Bravo", "Charlie" }, Names(data.GameSummariesDesc));
            Assert.Equal(new[] { "Charlie", "Bravo", "Delta", "Alpha" }, Names(data.GameSummariesAsc));
            Assert.Equal(new[] { "Bravo" }, Names(data.CompletedGamesDesc));
            Assert.Equal(new[] { "Delta", "Bravo" }, Names(data.SteamGames));
            Assert.Equal(new[] { "Alpha" }, Names(data.GOGGames));
            Assert.Empty(data.XboxGames);
            Assert.Empty(data.ManualGames);
        }

        [Fact]
        public void DynamicGames_DefaultToNewestUnlock_AndFollowTheirKeys()
        {
            var data = Library();
            Assert.Equal(new[] { "Alpha", "Delta", "Bravo", "Charlie" }, Names(data.DynamicGameSummaries));

            data.DynamicGameSummariesProviderKey = "Steam";
            Assert.Equal(new[] { "Delta", "Bravo" }, Names(data.DynamicGameSummaries));
            Assert.Equal("Steam", data.DynamicGameSummariesProviderLabel);

            data.DynamicGameSummariesProviderKey = "All";
            data.DynamicGameSummariesFilterKey = "NotStarted";
            Assert.Equal(new[] { "Charlie" }, Names(data.DynamicGameSummaries));

            data.DynamicGameSummariesFilterKey = "Played";
            Assert.Equal(new[] { "Alpha" }, Names(data.DynamicGameSummaries));

            data.DynamicGameSummariesFilterKey = "All";
            data.DynamicGameSummariesSortKey = "Name";
            data.DynamicGameSummariesSortDirectionKey = "Ascending";
            Assert.Equal(new[] { "Alpha", "Bravo", "Charlie", "Delta" }, Names(data.DynamicGameSummaries));

            data.DynamicGameSummariesSortKey = "Progress";
            data.DynamicGameSummariesSortDirectionKey = "Descending";
            Assert.Equal(new[] { "Bravo", "Delta", "Alpha", "Charlie" }, Names(data.DynamicGameSummaries));
        }

        [Fact]
        public void ProviderOptions_AreAllThenEachProviderWithItsCount()
        {
            var options = Library().DynamicGameSummariesProviderOptions;

            Assert.Equal(new[] { "All", "GOG", "Steam" }, options.Select(o => o.Key));
            Assert.Equal(new[] { 3, 1, 2 }, options.Select(o => o.Count));
        }

        [Fact]
        public void NewLibrary_TellsWpfEveryListChanged()
        {
            var data = new ThemeData();
            var changed = new List<string>();
            data.PropertyChanged += (s, e) => changed.Add(e.PropertyName);

            data.ShowLibraryGames(new[] { Card("A", "Steam", 1, 1, 10) });

            Assert.Contains("SteamGames", changed);
            Assert.Contains("ManualGames", changed);
            Assert.Contains("GameSummariesDesc", changed);
            Assert.Contains("DynamicGameSummaries", changed);
            Assert.Contains("DynamicGameSummariesProviderOptions", changed);
        }

        [Fact]
        public void LibraryProviders_AreTheStoresAwNextReads_AndNothingElse()
        {
            Assert.Equal("Steam", ThemeKeys.ProviderOf(Guid.Parse("CB91DFC9-B977-43BF-8E70-55F46E410FAB")));
            Assert.Equal("Ubisoft", ThemeKeys.ProviderOf(Guid.Parse("C2F038E5-8B92-4877-91F1-DA9094155FC5")));
            Assert.Null(ThemeKeys.ProviderOf(Guid.Empty));
            Assert.Null(ThemeKeys.ProviderOf(Guid.Parse("7E4FBB5E-2AE3-48D4-8BA0-6B30E7A4E287")));
        }

        [Fact]
        public void GameTally_KeepsCountsAndNewestUnlock_ForTheCards()
        {
            var tally = GameTally.From(new BridgeGame { Achievements = new List<BridgeAchievement> { Ach("a", true, 50), Ach("b", true, 70), Ach("c", false) } });

            Assert.Equal(2, tally.UnlockedCount);
            Assert.Equal(3, tally.AchievementCount);
            Assert.Equal(70, tally.LastUnlock);
        }

        [Theory]
        [InlineData("en_US.xaml")]
        [InlineData("fr_FR.xaml")]
        public void EveryOptionLabel_IsTranslated(string file)
        {
            var path = System.IO.Path.Combine(ThemeMigrationTests.Fixtures(), "..", "..", "..", "Localization", file);
            var text = System.IO.File.ReadAllText(path);
            var keys = ThemeKeys.AchievementFilters.Concat(ThemeKeys.AchievementSorts).Concat(ThemeKeys.CategoryFilters).Concat(ThemeKeys.CategorySorts)
                .Concat(ThemeKeys.GameFilters).Concat(ThemeKeys.GameSorts).Concat(ThemeKeys.Directions).Concat(new[] { "Visible", "Hidden", "Started" });

            foreach (var key in keys.Distinct())
            {
                Assert.Contains("x:Key=\"LOCAwNextList" + key + "\"", text);
            }
        }

        [Fact]
        public void LibraryTally_ListsItsGames()
        {
            var library = new LibraryTally();
            var id = Guid.NewGuid();
            library.Record(id, false, Game(Ach("a", true, 5)));

            var games = library.Games();

            Assert.Single(games);
            Assert.Equal(id, games[0].Key);
        }
    }
}
