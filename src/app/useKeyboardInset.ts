import { useEffect } from 'react'

/** بالآيفون الكيبورد بيغطي الأشياء الثابتة تحت، فبنقيس ارتفاعه وبنرفعها فوقه. */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const h = Math.max(0, innerHeight - vv.height - vv.offsetTop)
      // أقل من هيك بيكون شريط المتصفح أو زوم، مش كيبورد
      document.documentElement.style.setProperty('--kb', h > 120 && vv.scale < 1.05 ? `${Math.round(h)}px` : '0px')
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
}
