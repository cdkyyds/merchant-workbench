import { createApp } from 'vue'
import { createPinia } from 'pinia'
import Antd from 'ant-design-vue'
import 'ant-design-vue/dist/reset.css'
import App from './App.vue'
import router from './router'
import autofit from 'autofit.js'
import './styles.css'
import './styles/fy-form.css'

const hash = location.hash
if (hash.length > 1 && !hash.startsWith('#/')) {
  location.replace(`${location.pathname}${location.search}#/${hash.slice(1)}`)
} else {
  autofit.init({
    el: '#app',
    dw: 1440,
    dh: 900,
    resize: true,
  }, false)
  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  app.use(Antd)
  app.mount('#app')
}
