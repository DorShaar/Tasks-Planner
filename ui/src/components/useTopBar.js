import { ColorMode } from '../theme/appTheme';
import { useColorMode } from '../theme/ColorMode';

export default function useTopBar(onHome) {
  const { mode, toggle } = useColorMode();
  const isDark = mode === ColorMode.Dark;

  const goHome = (event) => {
    event.preventDefault();
    onHome();
  };

  return { isDark, themeLabel: isDark ? 'Light theme' : 'Dark theme', toggleTheme: toggle, goHome };
}
