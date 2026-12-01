using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Input;
using Playnite.SDK;

namespace AwNext.Playnite
{
    /// <summary>
    /// The lists of Playnite Achievements' fullscreen views (Solaris' achievement windows), under its
    /// names: the selected game's DynamicAchievements and the library's DynamicGameSummaries, with
    /// the filter, sort and direction keys themes bind two-way. Every list is replaced whole, on the
    /// UI thread, so WPF never sees one change under it.
    /// </summary>
    public partial class ThemeData
    {
        private static readonly ICommand Nothing = new RelayCommand(() => { });
        private static readonly StringComparer Text = StringComparer.CurrentCultureIgnoreCase;

        private List<ThemeAchievement> gameAchievements = new List<ThemeAchievement>();
        private List<ThemeAchievement> dynamicAchievements = new List<ThemeAchievement>();
        private string achievementsFilterKey = ThemeKeys.All;
        private string achievementsSortKey = ThemeKeys.UnlockTime;
        private string achievementsDirectionKey = ThemeKeys.Descending;
        private string categoryLabelKey = ThemeKeys.All;
        private List<ThemeOption> achievementsFilterOptions;
        private List<ThemeOption> achievementsSortOptions;
        private List<ThemeOption> achievementsDirectionOptions;
        private List<ThemeOption> categoryLabelOptions = new List<ThemeOption>();

        private string categoriesFilterKey = ThemeKeys.All;
        private string categoriesSortKey = ThemeKeys.Default;
        private string categoriesDirectionKey = ThemeKeys.Descending;
        private List<ThemeOption> categoriesFilterOptions;
        private List<ThemeOption> categoriesSortOptions;
        private List<ThemeOption> categoriesDirectionOptions;

        private List<ThemeGameSummary> allGames = new List<ThemeGameSummary>();
        private List<ThemeGameSummary> dynamicGames = new List<ThemeGameSummary>();
        private Dictionary<string, List<ThemeGameSummary>> providerGames = new Dictionary<string, List<ThemeGameSummary>>(StringComparer.OrdinalIgnoreCase);
        private string gamesFilterKey = ThemeKeys.All;
        private string gamesSortKey = ThemeKeys.LastUnlock;
        private string gamesDirectionKey = ThemeKeys.Descending;
        private string gamesProviderKey = ThemeKeys.All;
        private List<ThemeOption> gamesFilterOptions;
        private List<ThemeOption> gamesSortOptions;
        private List<ThemeOption> gamesDirectionOptions;
        private List<ThemeOption> gamesProviderOptions;

        // Selected game: Views/Addons/PlayniteAchievementsGame.xaml in Solaris.
        public List<ThemeAchievement> DynamicAchievements { get => dynamicAchievements; private set => SetValue(ref dynamicAchievements, value); }

        public string DynamicAchievementsFilterKey
        {
            get => achievementsFilterKey;
            set => SetKey(ref achievementsFilterKey, value, ThemeKeys.AchievementFilters, ref achievementsFilterOptions, nameof(DynamicAchievementsFilterOptions), RefreshAchievements, nameof(DynamicAchievementsFilterKey), nameof(DynamicAchievementsFilterLabel));
        }

        public string DynamicAchievementsFilterLabel => ThemeKeys.Label(achievementsFilterKey);
        public List<ThemeOption> DynamicAchievementsFilterOptions => achievementsFilterOptions ?? (achievementsFilterOptions = ThemeOption.For(ThemeKeys.AchievementFilters, achievementsFilterKey));

        public string DynamicAchievementsSortKey
        {
            get => achievementsSortKey;
            set => SetKey(ref achievementsSortKey, value, ThemeKeys.AchievementSorts, ref achievementsSortOptions, nameof(DynamicAchievementsSortOptions), RefreshAchievements, nameof(DynamicAchievementsSortKey), nameof(DynamicAchievementsSortLabel));
        }

        public string DynamicAchievementsSortLabel => ThemeKeys.Label(achievementsSortKey);
        public List<ThemeOption> DynamicAchievementsSortOptions => achievementsSortOptions ?? (achievementsSortOptions = ThemeOption.For(ThemeKeys.AchievementSorts, achievementsSortKey));

        public string DynamicAchievementsSortDirectionKey
        {
            get => achievementsDirectionKey;
            set => SetKey(ref achievementsDirectionKey, value, ThemeKeys.Directions, ref achievementsDirectionOptions, nameof(DynamicAchievementsSortDirectionOptions), RefreshAchievements, nameof(DynamicAchievementsSortDirectionKey), nameof(DynamicAchievementsSortDirectionLabel));
        }

        public string DynamicAchievementsSortDirectionLabel => ThemeKeys.Label(achievementsDirectionKey);
        public List<ThemeOption> DynamicAchievementsSortDirectionOptions => achievementsDirectionOptions ?? (achievementsDirectionOptions = ThemeOption.For(ThemeKeys.Directions, achievementsDirectionKey));

        /// <summary>Solaris binds it one-way to source: the category box only ever writes it.</summary>
        public string DynamicAchievementsCategoryLabelFilterKey
        {
            get => categoryLabelKey;
            set
            {
                List<ThemeOption> unused = categoryLabelOptions;
                SetKey(ref categoryLabelKey, value, new[] { ThemeKeys.All, ThemeKeys.Default }, ref unused, null, RefreshAchievements, nameof(DynamicAchievementsCategoryLabelFilterKey), nameof(DynamicAchievementsCategoryLabelFilterLabel));
            }
        }

        public string DynamicAchievementsCategoryLabelFilterLabel => ThemeKeys.Label(categoryLabelKey);
        public List<ThemeOption> DynamicAchievementCategoryLabelFilterOptions { get => categoryLabelOptions; private set => SetValue(ref categoryLabelOptions, value); }

        /// <summary>
        /// Always empty, as Playnite Achievements leaves it for a game with a single category: AW Next
        /// has none, so a lone "Default" card would only repeat the game.
        /// </summary>
        public List<ThemeGameSummary> DynamicCategorySummaries { get; } = new List<ThemeGameSummary>();
        public bool HasCategorySummaries => false;

        public string DynamicCategorySummariesFilterKey
        {
            get => categoriesFilterKey;
            set => SetKey(ref categoriesFilterKey, value, ThemeKeys.CategoryFilters, ref categoriesFilterOptions, nameof(DynamicCategorySummariesFilterOptions), null, nameof(DynamicCategorySummariesFilterKey), nameof(DynamicCategorySummariesFilterLabel));
        }

        public string DynamicCategorySummariesFilterLabel => ThemeKeys.Label(categoriesFilterKey);
        public List<ThemeOption> DynamicCategorySummariesFilterOptions => categoriesFilterOptions ?? (categoriesFilterOptions = ThemeOption.For(ThemeKeys.CategoryFilters, categoriesFilterKey));

        public string DynamicCategorySummariesSortKey
        {
            get => categoriesSortKey;
            set => SetKey(ref categoriesSortKey, value, ThemeKeys.CategorySorts, ref categoriesSortOptions, nameof(DynamicCategorySummariesSortOptions), null, nameof(DynamicCategorySummariesSortKey), nameof(DynamicCategorySummariesSortLabel));
        }

        public string DynamicCategorySummariesSortLabel => ThemeKeys.Label(categoriesSortKey);
        public List<ThemeOption> DynamicCategorySummariesSortOptions => categoriesSortOptions ?? (categoriesSortOptions = ThemeOption.For(ThemeKeys.CategorySorts, categoriesSortKey));

        public string DynamicCategorySummariesSortDirectionKey
        {
            get => categoriesDirectionKey;
            set => SetKey(ref categoriesDirectionKey, value, ThemeKeys.Directions, ref categoriesDirectionOptions, nameof(DynamicCategorySummariesSortDirectionOptions), null, nameof(DynamicCategorySummariesSortDirectionKey), nameof(DynamicCategorySummariesSortDirectionLabel));
        }

        public string DynamicCategorySummariesSortDirectionLabel => ThemeKeys.Label(categoriesDirectionKey);
        public List<ThemeOption> DynamicCategorySummariesSortDirectionOptions => categoriesDirectionOptions ?? (categoriesDirectionOptions = ThemeOption.For(ThemeKeys.Directions, categoriesDirectionKey));

        /// <summary>Playnite Achievements' editor: here AW Next's achievements window for the selected game.</summary>
        public ICommand OpenManageAchievementsWindow { get; internal set; } = Nothing;

        /// <summary>Asks AW Next about the selected game again.</summary>
        public ICommand SingleGameRefreshCommand { get; internal set; } = Nothing;

        /// <summary>The selected game's achievements, for their pictures.</summary>
        internal List<ThemeAchievement> GameAchievements => gameAchievements;

        private void ShowAchievements(List<ThemeAchievement> achievements)
        {
            gameAchievements = achievements;
            DynamicAchievementCategoryLabelFilterOptions = achievements.Count == 0
                ? new List<ThemeOption>()
                : new List<ThemeOption> { new ThemeOption(ThemeKeys.All, ThemeKeys.Label(ThemeKeys.All), achievements.Count), new ThemeOption(ThemeKeys.Default, ThemeKeys.Label(ThemeKeys.Default), achievements.Count) };
            RefreshAchievements();
        }

        private void RefreshAchievements()
        {
            var kept = ThemeListRules.FilterAchievements(gameAchievements, achievementsFilterKey, categoryLabelKey);
            DynamicAchievements = ThemeListRules.SortAchievements(kept, achievementsSortKey, achievementsDirectionKey);
        }

        // Library: Views/Addons/PlayniteAchievementsMain.xaml in Solaris.
        public List<ThemeGameSummary> DynamicGameSummaries { get => dynamicGames; private set => SetValue(ref dynamicGames, value); }

        public string DynamicGameSummariesFilterKey
        {
            get => gamesFilterKey;
            set => SetKey(ref gamesFilterKey, value, ThemeKeys.GameFilters, ref gamesFilterOptions, nameof(DynamicGameSummariesFilterOptions), RefreshGames, nameof(DynamicGameSummariesFilterKey), nameof(DynamicGameSummariesFilterLabel));
        }

        public string DynamicGameSummariesFilterLabel => ThemeKeys.Label(gamesFilterKey);
        public List<ThemeOption> DynamicGameSummariesFilterOptions => gamesFilterOptions ?? (gamesFilterOptions = ThemeOption.For(ThemeKeys.GameFilters, gamesFilterKey));

        public string DynamicGameSummariesSortKey
        {
            get => gamesSortKey;
            set => SetKey(ref gamesSortKey, value, ThemeKeys.GameSorts, ref gamesSortOptions, nameof(DynamicGameSummariesSortOptions), RefreshGames, nameof(DynamicGameSummariesSortKey), nameof(DynamicGameSummariesSortLabel));
        }

        public string DynamicGameSummariesSortLabel => ThemeKeys.Label(gamesSortKey);
        public List<ThemeOption> DynamicGameSummariesSortOptions => gamesSortOptions ?? (gamesSortOptions = ThemeOption.For(ThemeKeys.GameSorts, gamesSortKey));

        public string DynamicGameSummariesSortDirectionKey
        {
            get => gamesDirectionKey;
            set => SetKey(ref gamesDirectionKey, value, ThemeKeys.Directions, ref gamesDirectionOptions, nameof(DynamicGameSummariesSortDirectionOptions), RefreshGames, nameof(DynamicGameSummariesSortDirectionKey), nameof(DynamicGameSummariesSortDirectionLabel));
        }

        public string DynamicGameSummariesSortDirectionLabel => ThemeKeys.Label(gamesDirectionKey);
        public List<ThemeOption> DynamicGameSummariesSortDirectionOptions => gamesDirectionOptions ?? (gamesDirectionOptions = ThemeOption.For(ThemeKeys.Directions, gamesDirectionKey));

        public string DynamicGameSummariesProviderKey
        {
            get => gamesProviderKey;
            set => SetKey(ref gamesProviderKey, value, ThemeKeys.Providers.Concat(new[] { ThemeKeys.All }), ref gamesProviderOptions, nameof(DynamicGameSummariesProviderOptions), RefreshGames, nameof(DynamicGameSummariesProviderKey), nameof(DynamicGameSummariesProviderLabel));
        }

        public string DynamicGameSummariesProviderLabel => ThemeKeys.ProviderName(gamesProviderKey);
        public List<ThemeOption> DynamicGameSummariesProviderOptions => gamesProviderOptions ?? (gamesProviderOptions = ProviderOptions(allGames, gamesProviderKey));

        /// <summary>Every game with achievements, newest unlock first (then progress, then name), as there.</summary>
        public List<ThemeGameSummary> GameSummariesDesc { get; private set; } = new List<ThemeGameSummary>();
        public List<ThemeGameSummary> GameSummariesAsc { get; private set; } = new List<ThemeGameSummary>();
        public List<ThemeGameSummary> CompletedGamesDesc { get; private set; } = new List<ThemeGameSummary>();
        public List<ThemeGameSummary> CompletedGamesAsc { get; private set; } = new List<ThemeGameSummary>();
        public List<ThemeGameSummary> AllGamesWithAchievements => GameSummariesDesc;

        public List<ThemeGameSummary> SteamGames => Of("Steam");
        public List<ThemeGameSummary> GOGGames => Of("GOG");
        public List<ThemeGameSummary> EpicGames => Of("Epic");
        public List<ThemeGameSummary> BattleNetGames => Of("BattleNet");
        public List<ThemeGameSummary> EAGames => Of("EA");
        public List<ThemeGameSummary> XboxGames => Of("Xbox");
        public List<ThemeGameSummary> PSNGames => Of("PSN");
        public List<ThemeGameSummary> RetroAchievementsGames => Of("RetroAchievements");
        public List<ThemeGameSummary> AppleGames => Of("Apple");
        public List<ThemeGameSummary> GooglePlayGames => Of("GooglePlay");
        public List<ThemeGameSummary> HoyoverseGames => Of("Hoyoverse");
        public List<ThemeGameSummary> UbisoftGames => Of("Ubisoft");
        public List<ThemeGameSummary> RPCS3Games => Of("RPCS3");
        public List<ThemeGameSummary> XeniaGames => Of("Xenia");
        public List<ThemeGameSummary> ShadPS4Games => Of("ShadPS4");
        public List<ThemeGameSummary> GameJoltGames => Of("GameJolt");
        public List<ThemeGameSummary> RiotGames => Of("Riot");
        public List<ThemeGameSummary> FFXIVGames => Of("FFXIV");
        public List<ThemeGameSummary> ManualGames => Of("Manual");

        /// <summary>Ask AW Next again about every game, the installed ones, the recently played ones, the favorites.</summary>
        public ICommand FullRefreshCommand { get; internal set; } = Nothing;
        public ICommand InstalledRefreshCommand { get; internal set; } = Nothing;
        public ICommand RecentRefreshCommand { get; internal set; } = Nothing;
        public ICommand FavoritesRefreshCommand { get; internal set; } = Nothing;

        /// <summary>Paints the library's games; called on the UI thread.</summary>
        public void ShowLibraryGames(IEnumerable<ThemeGameSummary> games)
        {
            allGames = (games ?? Enumerable.Empty<ThemeGameSummary>()).Where(g => g != null).ToList();
            GameSummariesDesc = allGames.OrderByDescending(g => g.LastUnlockDate).ThenByDescending(g => g.Progress).ThenBy(g => g.Name, Text).ToList();
            GameSummariesAsc = allGames.OrderBy(g => g.LastUnlockDate).ThenByDescending(g => g.Progress).ThenBy(g => g.Name, Text).ToList();
            CompletedGamesDesc = GameSummariesDesc.Where(g => g.IsCompleted).ToList();
            CompletedGamesAsc = GameSummariesAsc.Where(g => g.IsCompleted).ToList();
            providerGames = ThemeKeys.Providers.ToDictionary(k => k, k => GameSummariesDesc.Where(g => ThemeKeys.Same(g.ProviderKey, k)).ToList(), StringComparer.OrdinalIgnoreCase);
            gamesProviderOptions = null;

            var changed = new[] { nameof(GameSummariesDesc), nameof(GameSummariesAsc), nameof(CompletedGamesDesc), nameof(CompletedGamesAsc), nameof(AllGamesWithAchievements), nameof(DynamicGameSummariesProviderOptions) };
            foreach (var name in changed.Concat(ThemeKeys.Providers.Select(k => k + "Games")))
            {
                OnPropertyChanged(name);
            }

            RefreshGames();
        }

        private List<ThemeGameSummary> Of(string provider) =>
            providerGames.TryGetValue(provider, out var games) ? games : new List<ThemeGameSummary>();

        private void RefreshGames()
        {
            var kept = ThemeListRules.FilterGames(allGames, gamesProviderKey, gamesFilterKey);
            DynamicGameSummaries = ThemeListRules.SortGames(kept, gamesSortKey, gamesDirectionKey);
        }

        /// <summary>All, then each provider present with its game count, by name; the selected one is kept even when empty.</summary>
        internal static List<ThemeOption> ProviderOptions(IEnumerable<ThemeGameSummary> games, string selected)
        {
            var counts = games.Where(g => g.ProviderKey.Length > 0)
                .GroupBy(g => g.ProviderKey, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.Count(), StringComparer.OrdinalIgnoreCase);
            if (!string.IsNullOrWhiteSpace(selected) && !ThemeKeys.Same(selected, ThemeKeys.All) && !counts.ContainsKey(selected))
            {
                counts[selected] = 0;
            }

            var options = new List<ThemeOption> { new ThemeOption(ThemeKeys.All, ThemeKeys.ProviderName(ThemeKeys.All), counts.Values.Sum()) };
            options.AddRange(counts.Keys.OrderBy(ThemeKeys.ProviderName, Text).Select(k => new ThemeOption(k, ThemeKeys.ProviderName(k), counts[k])));
            return options;
        }

        // An empty value is a combo box clearing its choice while its list is swapped: kept as it was.
        // A key the options do not list (a theme's own) gets an option of its own, as there.
        private void SetKey(ref string field, string value, IEnumerable<string> known, ref List<ThemeOption> options, string optionsName, Action refresh, params string[] changed)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return;
            }

            var key = ThemeKeys.Canonical(value.Trim(), known);
            if (key == field)
            {
                return;
            }

            field = key;
            foreach (var name in changed)
            {
                OnPropertyChanged(name);
            }

            if (optionsName != null && options != null && !ThemeOption.Lists(options, key))
            {
                options = null;
                OnPropertyChanged(optionsName);
            }

            refresh?.Invoke();
        }
    }
}
