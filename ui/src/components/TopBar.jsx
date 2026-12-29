import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import DarkModeRounded from '@mui/icons-material/DarkModeRounded';
import LightModeRounded from '@mui/icons-material/LightModeRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import useTopBar from './useTopBar';

/** Every view shares this bar: the page's name leads home, then come what the view adds, settings and the theme. */
export default function TopBar({ onHome, onSettings, children }) {
  const { isDark, themeLabel, toggleTheme, goHome } = useTopBar(onHome);

  return (
    <AppBar position="static">
      <Toolbar sx={{ gap: 1.5 }}>
        <Box
          component="a"
          href="/"
          onClick={goHome}
          sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'inherit', textDecoration: 'none' }}
        >
          <AccountTreeRounded aria-hidden />
          <Typography variant="h6" component="span" sx={{ whiteSpace: 'nowrap' }}>Tasks planner</Typography>
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1.5 }}>{children}</Box>
        <Tooltip title="Settings">
          <IconButton color="inherit" aria-label="Settings" onClick={onSettings}><SettingsRounded /></IconButton>
        </Tooltip>
        <Tooltip title={themeLabel}>
          <IconButton color="inherit" aria-label={themeLabel} onClick={toggleTheme}>
            {isDark ? <LightModeRounded /> : <DarkModeRounded />}
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
}
