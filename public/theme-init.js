try {
  var theme = localStorage.getItem('simops_theme');
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else if (theme === 'light') {
    document.documentElement.classList.remove('dark');
  }
} catch (_) {}
