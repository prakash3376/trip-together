const process = require('node:process');

if (process.env.EAS_BUILD_PROFILE === 'preview') {
  const apiUrl = URL.parse(process.env.EXPO_PUBLIC_API_URL?.trim() ?? '');
  if (!apiUrl || apiUrl.protocol !== 'https:' || apiUrl.username || apiUrl.password ||
      apiUrl.pathname !== '/' || apiUrl.search || apiUrl.hash) {
    console.error('Set EXPO_PUBLIC_API_URL in the EAS preview environment to the Render HTTPS origin, without /health or credentials.');
    process.exitCode = 1;
  }
}
