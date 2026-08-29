import { defineConfig } from '@tarojs/cli'
import path from 'path'

const config = defineConfig({
  projectName: 'weapp-ielts-vocab',
  date: '2026-08-29',
  designWidth: 750,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    828: 1.81 / 2,
  },
  sourceRoot: 'src',
  outputRoot: 'dist',
  plugins: [],
  defineConstants: {
    'process.env.SUPABASE_URL': JSON.stringify(process.env.SUPABASE_URL || ''),
    'process.env.SUPABASE_ANON_KEY': JSON.stringify(process.env.SUPABASE_ANON_KEY || ''),
  },
  copy: {
    patterns: [{ from: 'src/assets', to: 'dist/assets' }],
    options: {},
  },
  framework: 'react',
  compiler: 'webpack5',
  cache: { enable: false },
  alias: {
    '@': path.resolve(__dirname, 'src'),
  },
  mini: {
    postcss: {
      pxtransform: { enable: true },
      cssModules: { enable: false },
    },
    webpackChain(chain) {
      chain.resolve.alias.set('@', path.resolve(__dirname, 'src'))
    },
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    postcss: {
      autoprefixer: { enable: true },
      cssModules: { enable: false },
    },
    webpackChain(chain) {
      chain.resolve.alias.set('@', path.resolve(__dirname, 'src'))
    },
  },
  rn: { appName: 'weappieltsvocab' },
})

export default config
