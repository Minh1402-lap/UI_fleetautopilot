/* Quản lý nền của prototype và giới hạn lựa chọn theo vai trò đang mở. */
(() => {
  const key='fleet-autopilot-ui-theme-v1';
  const colors={light:'#d2dbe2',dark:'#080808',amber:'#080a0c',moss:'#13190d','huong-sen':'#e9dbb6'};
  function allowed(theme) {
    const role=new URLSearchParams(location.search).get('role');
    if(theme==='huong-sen')return ['dispatch','system_admin','admin_system'].includes(role);
    if(role==='driver')return theme==='light'||theme==='dark';
    return Object.hasOwn(colors,theme);
  }
  const requested=new URLSearchParams(location.search).get('theme');
  let saved;
  try { saved=localStorage.getItem(key); } catch {}
  let current=allowed(requested)?requested:(allowed(saved)?saved:'light');
  function apply(theme,persist=false) {
    if(!allowed(theme))return;
    current=theme;
    document.documentElement.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',colors[theme]);
    document.querySelectorAll('[data-theme-option]').forEach(button=>{
      button.hidden=button.disabled=!allowed(button.dataset.themeOption);
      button.setAttribute('aria-pressed',String(button.dataset.themeOption===theme));
    });
    const selector=document.querySelector('#theme-select');
    if(selector){
      for(const option of selector.options)option.hidden=option.disabled=!allowed(option.value);
      selector.value=theme;
    }
    const brand=document.querySelector('.brand');
    if(brand){const link=new URL(location.href);link.searchParams.set('theme',theme);brand.href=link.href;}
    if(persist) {
      try {localStorage.setItem(key,theme);} catch {}
      const url=new URL(location.href);url.searchParams.set('theme',theme);history.replaceState(null,'',url);
    }
  }
  apply(current);
  function syncRoleTheme(){
    const theme=new URLSearchParams(location.search).get('theme');
    apply(allowed(theme)?theme:allowed(current)?current:'light');
  }
  window.addEventListener('popstate',syncRoleTheme);
  window.addEventListener('fleet:role-render',syncRoleTheme);
  document.addEventListener('DOMContentLoaded',()=>{
    syncRoleTheme();
    document.querySelectorAll('[data-theme-option]').forEach(button=>button.addEventListener('click',()=>apply(button.dataset.themeOption,true)));
    document.querySelector('#theme-select')?.addEventListener('change',event=>apply(event.target.value,true));
  });
})();
