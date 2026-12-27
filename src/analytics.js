// Only the Pages build has a measurement ID. Don't load third-party code
// while browsing the menu, playing offline or watching a restored replay.
export function gameStats(id,win){
  if(!/^G-[A-Z0-9]+$/.test(id) || win.location.protocol!=='https:')return null
  let enabled=false,loaded=false,attempt=null
  function tag(){ win.dataLayer.push(arguments) }
  function send(event,k,params={}){
    try{
      if(!loaded){
        win.dataLayer??=[]
        tag('js',new Date())
        tag('config',id,{
          send_page_view:false,allow_google_signals:false,
          allow_ad_personalization_signals:false,
          page_location:win.location.origin+win.location.pathname
        })
        const script=win.document.createElement('script')
        script.async=true
        script.src='https://www.googletagmanager.com/gtag/js?id='+id
        win.document.head.append(script)
        loaded=true
      }
      const data={hill:'K'+k,...params}
      // Separate rows in the standard Events report, no custom dimensions needed.
      tag('event','jump_'+event,data)
      tag('event',event+'_k'+k,data)
    }catch{ /* Blocking analytics must never interrupt a jump. */ }
  }
  return {
    consent(allowed){
      enabled=allowed===true
      win['ga-disable-'+id]=!enabled
      if(!enabled)attempt=null
    },
    start(j){
      if(!enabled || attempt===j)return
      attempt=j
      send('start',j.h.k)
    },
    finish(j){
      if(j!==attempt)return
      attempt=null
      send('finish',j.h.k,{distance_m:j.distance})
    }
  }
}
