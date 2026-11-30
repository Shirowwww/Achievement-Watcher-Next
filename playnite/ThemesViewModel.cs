using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Playnite.SDK;

namespace AwNext.Playnite
{
    /// <summary>The Themes section of the extension settings: convert a SuccessStory theme, or undo it.</summary>
    public class ThemesViewModel : ObservableObject
    {
        private static readonly ILogger logger = LogManager.GetLogger();

        private readonly Func<string[]> themeRoots;
        private List<ThemeInfo> convertible = new List<ThemeInfo>();
        private List<ThemeInfo> notConvertible = new List<ThemeInfo>();
        private List<ThemeInfo> converted = new List<ThemeInfo>();
        private string status = string.Empty;
        private bool busy;
        private bool noneFound;

        public ThemesViewModel(Func<string[]> themeRoots)
        {
            this.themeRoots = themeRoots;
            ConvertCommand = new RelayCommand<ThemeInfo>(theme => _ = RunAsync(theme, m => m.Convert(theme.Folder), "LOCAwNextThemeConvertDone"), theme => theme != null && !Busy);
            RevertCommand = new RelayCommand<ThemeInfo>(theme => _ = RunAsync(theme, m => m.Revert(theme.Folder), "LOCAwNextThemeRevertDone"), theme => theme != null && !Busy);
        }

        public List<ThemeInfo> Convertible { get => convertible; private set => SetValue(ref convertible, value); }
        public List<ThemeInfo> NotConvertible { get => notConvertible; private set => SetValue(ref notConvertible, value); }
        public List<ThemeInfo> Converted { get => converted; private set => SetValue(ref converted, value); }

        /// <summary>The last action's outcome, or why the themes could not be listed.</summary>
        public string Status { get => status; private set => SetValue(ref status, value); }

        public bool Busy { get => busy; private set => SetValue(ref busy, value); }

        /// <summary>No installed desktop or fullscreen theme uses SuccessStory or Playnite Achievements.</summary>
        public bool NoneFound { get => noneFound; private set => SetValue(ref noneFound, value); }

        public RelayCommand<ThemeInfo> ConvertCommand { get; }
        public RelayCommand<ThemeInfo> RevertCommand { get; }

        public async Task LoadAsync()
        {
            try
            {
                var themes = await Task.Run(() => Migration().Discover(themeRoots())).ConfigureAwait(true);
                var fullscreenLabel = ResourceProvider.GetString("LOCAwNextThemeFullscreen");
                themes.ForEach(t => t.Label = t.Fullscreen ? string.Format(fullscreenLabel, t.Name) : t.Name);
                Convertible = themes.Where(t => t.State == ThemeState.Convertible).ToList();
                NotConvertible = themes.Where(t => t.State == ThemeState.NotConvertible).ToList();
                Converted = themes.Where(t => t.State == ThemeState.Converted).ToList();
                NoneFound = themes.Count == 0;
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException || e is ThemeMigrationException)
            {
                logger.Error(e, "Installed themes could not be listed");
                Status = string.Format(ResourceProvider.GetString("LOCAwNextThemeFailed"), e.Message);
            }
        }

        private async Task RunAsync(ThemeInfo theme, Func<ThemeMigration, int> action, string doneKey)
        {
            Busy = true;
            try
            {
                await Task.Run(() => action(Migration())).ConfigureAwait(true);
                Status = string.Format(ResourceProvider.GetString(doneKey), theme.Name);
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException || e is ThemeMigrationException)
            {
                logger.Error(e, $"Theme {theme.Name} could not be changed");
                Status = string.Format(ResourceProvider.GetString("LOCAwNextThemeFailed"), e.Message);
            }
            finally
            {
                Busy = false;
            }

            await LoadAsync().ConfigureAwait(true);
        }

        private static ThemeMigration Migration() =>
            new ThemeMigration(ThemeMigration.ReadManifestId(Path.Combine(AwNextPlugin.ExtensionFolder, "extension.yaml")));
    }
}
