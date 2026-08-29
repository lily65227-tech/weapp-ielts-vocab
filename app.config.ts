const pages = [
  'pages/index/index',
  'pages/learn/index',
  'pages/wordbook/index',
  'pages/detail/index',
  'pages/login/index',
  'pages/settings/index',
  'pages/import/index',
  'pages/sentence/index',
  'pages/notebook/index',
]

export default defineAppConfig({
  pages,
  tabBar: {
    color: '#8896AE',
    selectedColor: '#1A3A6B',
    backgroundColor: '#FFFFFF',
    borderStyle: 'white',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '学习',
        iconPath: './assets/icons/english_unselected.png',
        selectedIconPath: './assets/icons/english_selected.png',
      },
      {
        pagePath: 'pages/wordbook/index',
        text: '生词本',
        iconPath: './assets/icons/book_unselected.png',
        selectedIconPath: './assets/icons/book_selected.png',
      },
    ],
  },
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#1A3A6B',
    navigationBarTitleText: '雅思词汇',
    navigationBarTextStyle: 'white',
  },
})
