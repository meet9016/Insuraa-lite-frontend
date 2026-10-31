/**
 * PostCSS configuration: runs Tailwind CSS (and autoprefixer) over the app's CSS.
 */
/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};

export default config;

