// The locales of ECharts ship as plain modules without types: what `registerLocale` takes (echarts.ts).
declare module 'echarts/i18n/langNL-obj.js' {
  const locale: Parameters<typeof import('echarts/core').registerLocale>[1];
  export default locale;
}
