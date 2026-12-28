using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using AwNext.Playnite;
using Xunit;

namespace AwNext.Playnite.Tests
{
    /// <summary>
    /// The theme migration on real theme files (Tests/Fixtures/Themes): Mythic and DefaultExtend made
    /// for SuccessStory, a Mythic moved to Playnite Achievements the way its migration does, and Aniki
    /// ReMake built on Playnite Achievements' own data.
    /// </summary>
    public class ThemeMigrationTests : IDisposable
    {
        private const string Id = "AwNextAchievements_4ae86d6e-6590-497f-adf9-0d373068627d";
        private readonly string desktop = Path.Combine(Path.GetTempPath(), "aw-themes-" + Guid.NewGuid().ToString("N"));
        private readonly string fullscreen;
        private readonly ThemeMigration migration = new ThemeMigration(Id);

        public ThemeMigrationTests()
        {
            fullscreen = desktop + "-fullscreen";
            Directory.CreateDirectory(desktop);
            Directory.CreateDirectory(fullscreen);
        }

        public void Dispose()
        {
            foreach (var root in new[] { desktop, fullscreen })
            {
                foreach (var file in Directory.GetFiles(root, "*", SearchOption.AllDirectories))
                {
                    File.SetAttributes(file, FileAttributes.Normal);
                }

                Directory.Delete(root, true);
            }
        }

        internal static string Fixtures()
        {
            for (var dir = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory); dir != null; dir = dir.Parent)
            {
                var candidate = Path.Combine(dir.FullName, "Fixtures", "Themes");
                if (Directory.Exists(candidate))
                {
                    return candidate;
                }
            }

            throw new DirectoryNotFoundException("Tests/Fixtures/Themes");
        }

        private string Install(string fixture, string folder = null, string root = null)
        {
            var source = Path.Combine(Fixtures(), fixture);
            var target = Path.Combine(root ?? desktop, folder ?? fixture);
            foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
            {
                var copy = Path.Combine(target, file.Substring(source.Length + 1));
                Directory.CreateDirectory(Path.GetDirectoryName(copy));
                File.Copy(file, copy);
            }

            return target;
        }

        private static Dictionary<string, byte[]> Snapshot(string theme) =>
            Directory.GetFiles(theme, "*", SearchOption.AllDirectories).ToDictionary(f => f.Substring(theme.Length), File.ReadAllBytes);

        private static string Text(string theme, string relative) => File.ReadAllText(Path.Combine(theme, relative));

        [Fact]
        public void MythicForSuccessStory_ReadsAwNextInEverySlotAndBinding()
        {
            var theme = Install("Mythic");

            Assert.Equal(ThemeState.Convertible, migration.Inspect(theme).State);
            Assert.Equal(2, migration.Convert(theme));

            var details = Text(theme, @"Views\DetailsViewGameOverview.xaml");
            Assert.Contains("x:Name=\"AwNext_PluginButton\"", details);
            Assert.Contains("x:Name=\"AwNext_PluginList\"", details);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=HasData", details);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=Unlocked", details);
            Assert.Contains("{DynamicResource LOCAwNextAchievements}", details);
            Assert.DoesNotContain("SuccessStory_Plugin", details);
            Assert.DoesNotContain("Plugin=SuccessStory", details);
            Assert.Contains("GridViewSectionOrderSuccessStory", Text(theme, @"Views\GridViewGameOverview.xaml"));
        }

        [Fact]
        public void DefaultExtend_RenamesTheViewItemAndItsElementBindings_ButNotTheThemesOwnStrings()
        {
            var theme = Install("DefaultExtend");
            var strings = File.ReadAllBytes(Path.Combine(theme, @"PluginLocalizations\SuccessStory.xaml"));

            migration.Convert(theme);

            var item = Text(theme, @"DerivedStyles\GridViewItemTemplate.xaml");
            Assert.Contains("x:Name=\"AwNext_PluginViewItem\"", item);
            Assert.Contains("ElementName=AwNext_PluginViewItem", item);
            Assert.Contains("Plugin=AwNext, Path=EnableIntegrationViewItem", item);
            var details = Text(theme, @"Views\DetailsViewGameOverview.xaml");
            Assert.Contains("x:Name=\"AwNext_PluginCompactList\"", details);
            Assert.Contains("Plugin=AwNext, Path=Percent", details);
            Assert.Equal(strings, File.ReadAllBytes(Path.Combine(theme, @"PluginLocalizations\SuccessStory.xaml")));
        }

        [Fact]
        public void ThemeMovedToPlayniteAchievements_IsConvertedFromItsLegacyAndModernNames()
        {
            var theme = Install("Mythic");
            MigrateLikePlayniteAchievements(Path.Combine(theme, @"Views\DetailsViewGameOverview.xaml"));
            MigrateLikePlayniteAchievements(Path.Combine(theme, @"Views\GridViewGameOverview.xaml"));

            Assert.Equal(ThemeState.Convertible, migration.Inspect(theme).State);
            migration.Convert(theme);

            var details = Text(theme, @"Views\DetailsViewGameOverview.xaml");
            Assert.Contains("x:Name=\"AwNext_PluginButton\"", details);
            Assert.Contains("x:Name=\"AwNext_PluginChart\"", details);
            Assert.Contains("Plugin=AwNext, Path=HasData", details);
            Assert.Contains("{PluginStatus Plugin=" + Id + ", Status=Installed}", details);
            Assert.Contains("{DynamicResource LOCAwNextAchievements}", details);
            Assert.DoesNotContain("PlayniteAchievements_", details);
            Assert.DoesNotContain("Plugin=PlayniteAchievements", details);
        }

        // Playnite Achievements' documented Full migration: every "SuccessStory" renamed, then its modern control names.
        private static void MigrateLikePlayniteAchievements(string file)
        {
            var modern = new Dictionary<string, string>
            {
                ["PluginButton"] = "AchievementButton", ["PluginChart"] = "AchievementBarChart", ["PluginCompactList"] = "AchievementCompactList",
                ["PluginCompactLocked"] = "AchievementCompactLockedList", ["PluginCompactUnlocked"] = "AchievementCompactUnlockedList",
                ["PluginList"] = "AchievementDataGrid", ["PluginProgressBar"] = "AchievementProgressBar", ["PluginUserStats"] = "AchievementStats",
                ["PluginViewItem"] = "AchievementViewItem",
            };
            var text = File.ReadAllText(file).Replace("SuccessStory", "PlayniteAchievements");
            text = modern.Aggregate(text, (t, pair) => t.Replace("PlayniteAchievements_" + pair.Key + "\"", "PlayniteAchievements_" + pair.Value + "\""));
            text = text.Replace("Path=HasData, FallbackValue=False}", "Path=ModernTheme.HasAchievements, FallbackValue=False}");
            text = text.Replace("<TabItem ", "<TabItem Tag=\"{PluginStatus Plugin=PlayniteAchievements, Status=Installed}\" ");
            File.WriteAllText(file, text, new UTF8Encoding(true));
        }

        [Fact]
        public void AnikiReMake_ConvertsPartly_KeepingWhatOnlyPlayniteAchievementsProvides()
        {
            var theme = Install("Aniki");
            var before = Snapshot(theme);

            var info = migration.Inspect(theme);
            Assert.Equal(ThemeState.Convertible, info.State);
            Assert.True(info.Partial);
            Assert.Contains("Path=", info.Reason);

            migration.Convert(theme);
            var converted = string.Concat(Directory.GetFiles(theme, "*.xaml", SearchOption.AllDirectories)
                .Where(f => !f.Contains(ThemeMigration.BackupFolderName)).Select(File.ReadAllText));
            Assert.Contains("Plugin=PlayniteAchievements", converted);
            Assert.Equal(ThemeState.Converted, migration.Inspect(theme).State);

            migration.Revert(theme);
            Assert.Equal(before, Snapshot(theme));
        }

        [Fact]
        public void ThemeWithOnlyUnsupportedData_StaysNotConvertible_AndIsLeftUntouched()
        {
            var theme = Path.Combine(desktop, "OnlyLists");
            Directory.CreateDirectory(theme);
            File.WriteAllText(Path.Combine(theme, "theme.yaml"), "Name: OnlyLists\n");
            File.WriteAllText(Path.Combine(theme, "Main.xaml"), "<Grid Tag=\"{PluginSettings Plugin=SuccessStory, Path=ListAchievements}\" />");
            var before = Snapshot(theme);

            var info = migration.Inspect(theme);

            Assert.Equal(ThemeState.NotConvertible, info.State);
            Assert.False(info.Partial);
            Assert.Throws<ThemeMigrationException>(() => migration.Convert(theme));
            Assert.Equal(before, Snapshot(theme));
        }

        [Fact]
        public void Revert_RestoresEveryFileByteForByte_AndRemovesTheBackup()
        {
            var mythic = Install("Mythic");
            var extend = Install("DefaultExtend");
            var before = new[] { Snapshot(mythic), Snapshot(extend) };
            migration.Convert(mythic);
            migration.Convert(extend);

            migration.Revert(mythic);
            migration.Revert(extend);

            Assert.Equal(before[0], Snapshot(mythic));
            Assert.Equal(before[1], Snapshot(extend));
            Assert.False(Directory.Exists(Path.Combine(mythic, ThemeMigration.BackupFolderName)));
        }

        [Fact]
        public void Conversion_KeepsTheBomAndCrlf_AndChangesOnlyTheRenamedText()
        {
            var theme = Install("Mythic");
            var file = Path.Combine(theme, @"Views\DetailsViewGameOverview.xaml");
            var original = File.ReadAllBytes(file);
            var expected = migration.Rewrite(new UTF8Encoding(false).GetString(original, 3, original.Length - 3), out _);

            migration.Convert(theme);

            var converted = File.ReadAllBytes(file);
            Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, converted.Take(3));
            Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }.Concat(Encoding.UTF8.GetBytes(expected)), converted);
            Assert.Equal(CountCrlf(original), CountCrlf(converted));
        }

        private static int CountCrlf(byte[] bytes) => Enumerable.Range(1, bytes.Length - 1).Count(i => bytes[i] == '\n' && bytes[i - 1] == '\r');

        [Theory]
        [InlineData("utf8")]
        [InlineData("utf16")]
        public void FilesWithoutBomOrInUtf16_AreWrittenBackInTheirOwnEncoding(string kind)
        {
            var theme = Path.Combine(desktop, "Small");
            Directory.CreateDirectory(theme);
            var file = Path.Combine(theme, "View.xaml");
            var encoding = kind == "utf8" ? (Encoding)new UTF8Encoding(false) : new UnicodeEncoding(false, true);
            var text = "<ContentControl x:Name=\"SuccessStory_PluginButton\" />\n<TextBlock Text=\"été\" />\n";
            File.WriteAllBytes(file, encoding.GetPreamble().Concat(encoding.GetBytes(text)).ToArray());

            migration.Convert(theme);

            var expected = text.Replace("SuccessStory_PluginButton", "AwNext_PluginButton");
            Assert.Equal(encoding.GetPreamble().Concat(encoding.GetBytes(expected)), File.ReadAllBytes(file));
        }

        [Fact]
        public void TextInsideAUrl_IsNotRewritten()
        {
            var text = "<!-- https://github.com/x/SuccessStory_PluginButton?Plugin=SuccessStory -->\r\n<ContentControl x:Name=\"SuccessStory_PluginButton\" />";

            var result = migration.Rewrite(text, out var unsupported);

            Assert.Equal("<!-- https://github.com/x/SuccessStory_PluginButton?Plugin=SuccessStory -->\r\n<ContentControl x:Name=\"AwNext_PluginButton\" />", result);
            Assert.Empty(unsupported);
        }

        [Fact]
        public void PathWritenBeforeThePlugin_IsRenamedToo()
        {
            var result = migration.Rewrite("{PluginSettings Path=LegacyData.Is100Percent, Plugin=PlayniteAchievements}", out var unsupported);

            Assert.Equal("{PluginSettings Path=Is100Percent, Plugin=AwNext}", result);
            Assert.Empty(unsupported);
        }

        // Lines from Solaris 1.3.10 (Button.xaml, StatisticsView.xaml, Main.xaml, SuccessStory.xaml).
        private const string SolarisStats =
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=CollectorLevel}\" />\n" +
            "<Condition Binding=\"{PluginSettings Plugin=PlayniteAchievements, Path=CollectorRank}\" Value=\"Bronze5\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=CollectorScore, StringFormat='{}{0:N0}'}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=PrestigeLevelProgress, StringFormat='{}{0}%'}\" />\n" +
            "<Condition Binding=\"{PluginSettings Plugin=PlayniteAchievements, Path=PrestigeRank}\" Value=\"Master1\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=GSPlat}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=TotalUltraRare.Unlocked}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=TotalOverall.Total, StringFormat='/{0}'}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=UltraRare.Unlocked, StringFormat='{}{0}/', FallbackValue='-/'}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=SuccessStory,Path=Rare.UnLocked, FallbackValue='-'}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=SuccessStory, Path=NoCommon.Total, FallbackValue='-'}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Path=LegacyData.GSRank, Plugin=PlayniteAchievements}\" />\n";

        [Fact]
        public void SolarisLibraryStatsAndRarityCounts_ConvertWithNothingUnsupported()
        {
            var result = migration.Rewrite(SolarisStats, out var unsupported);

            Assert.Empty(unsupported);
            Assert.DoesNotContain("PlayniteAchievements", result);
            Assert.DoesNotContain("SuccessStory", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=Library.CollectorRank}", result);
            Assert.Contains("Path=Library.CollectorScore, StringFormat='{}{0:N0}'", result);
            Assert.Contains("Path=Library.GSPlat}", result);
            Assert.Contains("Path=Library.TotalUltraRare.Unlocked}", result);
            Assert.Contains("Path=UltraRare.Unlocked, StringFormat", result);
            Assert.Contains("Plugin=AwNext,Path=Rare.Unlocked,", result);
            Assert.Contains("Path=Uncommon.Total,", result);
            Assert.Contains("{PluginSettings Path=Library.GSRank, Plugin=AwNext}", result);
        }

        // Lines from Solaris 1.3.10, Views/Addons/PlayniteAchievementsGame.xaml and PlayniteAchievementsMain.xaml.
        private const string SolarisLists =
            "<ComboBoxEx ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievementsFilterOptions}\"\n" +
            "    SelectedValue=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievementsFilterKey, Mode=TwoWay}\" />\n" +
            "<ComboBoxEx ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicCategorySummariesSortDirectionOptions}\"\n" +
            "    SelectedValue=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicCategorySummariesSortDirectionKey, Mode=TwoWay}\" Visibility=\"Collapsed\" />\n" +
            "<ComboBoxEx ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievementCategoryLabelFilterOptions}\"\n" +
            "    SelectedValue=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievementsCategoryLabelFilterKey, Mode=OneWayToSource}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievementsCategoryLabelFilterLabel}\" />\n" +
            "<ProgressBar Value=\"{PluginSettings Plugin=PlayniteAchievements, Path=ProgressPercentage}\" />\n" +
            "<CheckBoxEx Command=\"{PluginSettings Plugin=PlayniteAchievements, Path=OpenManageAchievementsWindow}\" />\n" +
            "<CheckBoxEx Command=\"{PluginSettings Plugin=PlayniteAchievements, Path=SingleGameRefreshCommand}\" />\n" +
            "<ListView ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicAchievements}\" />\n" +
            "<ListView ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicCategorySummaries}\" />\n" +
            "<DataTrigger Binding=\"{PluginSettings Plugin=PlayniteAchievements, Path=IsCompleted}\" Value=\"True\">\n" +
            "<ComboBoxEx ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicGameSummariesProviderOptions}\"\n" +
            "    SelectedValue=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicGameSummariesProviderKey, Mode=TwoWay}\" SelectedValuePath=\"Key\" />\n" +
            "<ComboBoxEx SelectedValue=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicGameSummariesSortDirectionKey, Mode=TwoWay}\" />\n" +
            "<Button Command=\"{PluginSettings Plugin=PlayniteAchievements, Path=FavoritesRefreshCommand}\" />\n" +
            "<Button Command=\"{PluginSettings Plugin=PlayniteAchievements, Path=FullRefreshCommand}\" />\n" +
            "<ListView ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicGameSummaries}\" />\n" +
            "<ListView ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=CompletedGamesAsc}\" />\n" +
            "<ListView ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=GameSummariesDesc}\" />\n" +
            "<ListView x:Name=\"SteamGames\" ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=SteamGames}\" />\n" +
            "<ListView x:Name=\"FFXIVGames\" ItemsSource=\"{PluginSettings Plugin=PlayniteAchievements, Path=FFXIVGames}\" />\n" +
            "<TextBlock Text=\"{PluginSettings Plugin=PlayniteAchievements, Path=DynamicGameSummariesProviderLabel}\" />\n";

        [Fact]
        public void SolarisAchievementWindows_ConvertWithNothingUnsupported()
        {
            var result = migration.Rewrite(SolarisLists, out var unsupported);

            Assert.Empty(unsupported);
            Assert.DoesNotContain("PlayniteAchievements", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=DynamicAchievementsFilterKey, Mode=TwoWay}", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=DynamicAchievementsCategoryLabelFilterKey, Mode=OneWayToSource}", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=Percent}", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=SteamGames}", result);
            Assert.Contains("{PluginSettings Plugin=AwNext, Path=FullRefreshCommand}", result);
        }

        [Fact]
        public void SolarisTwoWayKeys_HaveSetters_ForTheThemeToWrite()
        {
            var keys = new[]
            {
                "DynamicAchievementsFilterKey", "DynamicAchievementsSortKey", "DynamicAchievementsSortDirectionKey", "DynamicAchievementsCategoryLabelFilterKey",
                "DynamicCategorySummariesFilterKey", "DynamicCategorySummariesSortKey", "DynamicCategorySummariesSortDirectionKey",
                "DynamicGameSummariesFilterKey", "DynamicGameSummariesSortKey", "DynamicGameSummariesSortDirectionKey", "DynamicGameSummariesProviderKey",
            };

            foreach (var key in keys)
            {
                Assert.True(typeof(ThemeData).GetProperty(key)?.SetMethod?.IsPublic == true, key + " cannot be written by a theme");
            }
        }

        [Fact]
        public void EveryMappedPath_ExistsOnThemeData_SoNoConvertedBindingIsDead()
        {
            var text = string.Join("\n", MappedPaths().Select(p => "{PluginSettings Plugin=PlayniteAchievements, Path=" + p + "}"));
            var result = migration.Rewrite(text, out var unsupported);
            Assert.Empty(unsupported);

            var targets = System.Text.RegularExpressions.Regex.Matches(result, @"Path=([A-Za-z0-9_.]+)").Cast<System.Text.RegularExpressions.Match>().Select(m => m.Groups[1].Value);
            foreach (var target in targets)
            {
                var type = typeof(ThemeData);
                foreach (var part in target.Split('.'))
                {
                    var property = type.GetProperty(part);
                    Assert.True(property != null, target + " is not on ThemeData");
                    type = property.PropertyType;
                }
            }
        }

        private static IEnumerable<string> MappedPaths() =>
            ((Dictionary<string, string>)typeof(ThemeMigration).GetField("Paths", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).GetValue(null)).Keys;

        [Fact]
        public void SuccessStoryDataAwNextDoesNotHave_MakesTheThemeNotConvertible()
        {
            migration.Rewrite("{PluginSettings Plugin=SuccessStory, Path=ListAchievements}", out var unsupported);

            Assert.Equal(new[] { "Path=ListAchievements" }, unsupported);
        }

        [Fact]
        public void ConvertedTheme_IsOfferedForUndo_NotForConversionAgain()
        {
            var theme = Install("Mythic");
            migration.Convert(theme);

            Assert.Equal(ThemeState.Converted, migration.Inspect(theme).State);
            Assert.Throws<ThemeMigrationException>(() => migration.Convert(theme));
        }

        [Fact]
        public void UpdateReplacingOneFileOfTwo_KeepsTheOtherFilesOriginalForUndo()
        {
            var theme = Install("Mythic");
            var untouched = Path.Combine(theme, "Views", "GridViewGameOverview.xaml");
            var original = File.ReadAllBytes(untouched);
            migration.Convert(theme);
            var updatedFile = Path.Combine(theme, "Views", "DetailsViewGameOverview.xaml");
            var update = File.ReadAllBytes(Path.Combine(Fixtures(), "Mythic", "Views", "DetailsViewGameOverview.xaml"))
                .Concat(Encoding.UTF8.GetBytes("<!-- 1.64 -->")).ToArray();
            File.WriteAllBytes(updatedFile, update);

            migration.Convert(theme);
            migration.Revert(theme);

            Assert.Equal(update, File.ReadAllBytes(updatedFile));
            Assert.Equal(original, File.ReadAllBytes(untouched));
        }

        [Fact]
        public void ThemeConvertedByAnOlderVersionThatKnewFewerNames_StillUndoesToTheOriginal()
        {
            var theme = Install("Mythic");
            var file = Path.Combine(theme, "Views", "DetailsViewGameOverview.xaml");
            var original = File.ReadAllBytes(file);
            migration.Convert(theme);
            var olderResult = File.ReadAllText(file).Replace("AwNext_PluginProgressBar", "SuccessStory_PluginProgressBar");
            File.WriteAllText(file, olderResult, new UTF8Encoding(true));

            Assert.Equal(ThemeState.Convertible, migration.Inspect(theme).State);
            migration.Convert(theme);
            Assert.DoesNotContain("SuccessStory_", File.ReadAllText(file));
            migration.Revert(theme);

            Assert.Equal(original, File.ReadAllBytes(file));
        }

        [Fact]
        public void ThemeUpdatedAfterConversion_IsOfferedAgain_AndItsUpdateIsWhatUndoRestores()
        {
            var theme = Install("Mythic");
            migration.Convert(theme);
            var updatedFile = Path.Combine(theme, "Views", "DetailsViewGameOverview.xaml");
            var update = File.ReadAllBytes(Path.Combine(Fixtures(), "Mythic", "Views", "DetailsViewGameOverview.xaml"))
                .Concat(Encoding.UTF8.GetBytes("<!-- 1.64 -->")).ToArray();
            File.WriteAllBytes(updatedFile, update);

            Assert.Equal(ThemeState.Convertible, migration.Inspect(theme).State);
            migration.Convert(theme);
            migration.Revert(theme);

            Assert.Equal(update, File.ReadAllBytes(updatedFile));
        }

        [Fact]
        public void FailedWrite_PutsBackWhatWasAlreadyWritten_AndLeavesNoBackup()
        {
            var theme = Install("Mythic");
            var before = Snapshot(theme);
            File.SetAttributes(Path.Combine(theme, @"Views\GridViewGameOverview.xaml"), FileAttributes.ReadOnly);

            Assert.Throws<ThemeMigrationException>(() => migration.Convert(theme));

            Assert.Equal(before, Snapshot(theme));
            Assert.False(Directory.Exists(Path.Combine(theme, ThemeMigration.BackupFolderName)));
        }

        [Fact]
        public void Discover_ListsOnlyThemesThatUseSuccessStoryOrPlayniteAchievements_ByName()
        {
            Install("Mythic", "Mythic_e231");
            Install("Aniki", "Aniki_bb87");
            var plain = Path.Combine(desktop, "Plain");
            Directory.CreateDirectory(plain);
            File.WriteAllText(Path.Combine(plain, "View.xaml"), "<Grid />");

            var themes = migration.Discover(desktop);

            Assert.Equal(new[] { "Aniki ReMake", "Mythic" }, themes.Select(t => t.Name));
            Assert.Empty(migration.Discover(Path.Combine(desktop, "missing")));
        }

        [Fact]
        public void Discover_AlsoListsFullscreenThemes_MarkedAsFullscreen()
        {
            Install("Mythic");
            Install("HandheldHero", root: fullscreen);

            var themes = migration.Discover(desktop, fullscreen);

            Assert.Equal(new[] { "Handheld Hero", "Mythic" }, themes.Select(t => t.Name));
            Assert.Equal(new[] { true, false }, themes.Select(t => t.Fullscreen));
            Assert.All(themes, t => Assert.Equal(ThemeState.Convertible, t.State));
        }

        [Fact]
        public void FullscreenTheme_ConvertsItsSlotsAndTheBindingThatHidesThem_AndUndoes()
        {
            var theme = Install("HandheldHero", root: fullscreen);
            var before = Snapshot(theme);

            migration.Convert(theme);
            var view = Text(theme, Path.Combine("Views", "GameDetails.xaml"));

            Assert.DoesNotContain("SuccessStory_", view);
            Assert.Contains("x:Name=\"AwNext_PluginProgressBar\"", view);
            Assert.Contains("x:Name=\"AwNext_PluginCompactUnlocked\"", view);
            Assert.Contains("ElementName=AwNext_PluginProgressBar", view);

            migration.Revert(theme);
            Assert.Equal(before, Snapshot(theme));
        }

        [Fact]
        public void ManifestId_IsReadFromTheExtensionsYaml()
        {
            var yaml = Path.Combine(Directory.GetParent(Fixtures()).Parent.Parent.FullName, "extension.yaml");

            Assert.Equal(Id, ThemeMigration.ReadManifestId(yaml));
        }
    }
}
