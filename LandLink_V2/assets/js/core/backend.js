(()=>{
 const c=window.LANDLINK_CONFIG||{};
 const ready=!!(c.SUPABASE_URL?.startsWith('https://')&&!c.SUPABASE_URL.includes('YOUR_PROJECT')&&c.SUPABASE_ANON_KEY&&!c.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE'));
 window.llReady=ready;
 window.sb=ready?supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY):null;
 window.llEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 window.llMoney=n=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:0}).format(Number(n)||0);
 window.llRequireConfig=()=>{if(!window.llReady){alert('Connect Supabase first. Open assets/js/core/config.js and add your Project URL and anon public key. See README.md.');return false;}return true;};
 window.llUser=async()=>{if(!llRequireConfig())return null;const {data:{user}}=await sb.auth.getUser();return user;};
 window.llProfile=async()=>{const u=await llUser();if(!u)return null;const {data,error}=await sb.from('profiles').select('*').eq('id',u.id).single();if(error)throw error;return data;};
 window.llGuard=async({admin=false,approved=true}={})=>{
  try{
   const u=await llUser();if(!u){location.href='login.html';return null;}
   const p=await llProfile();
   if(admin&&p.role!=='admin'){alert('Administrator access required.');location.href='dashboard.html';return null;}
    if(approved&&p.account_status!=='approved'&&p.role!=='admin'){
     const status = p.account_status === 'rejected' ? 'DISABLED' : (p.account_status === 'pending' ? 'PENDING APPROVAL' : p.account_status.toUpperCase());
     const statusColor = p.account_status === 'rejected' ? '#b42318' : '#9a6700';
     document.body.innerHTML=`
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5efe4;padding:24px">
       <div style="background:#fff;border:1px solid #e2d7c4;border-radius:14px;padding:32px 28px;max-width:440px;width:100%;text-align:center;box-shadow:0 4px 14px rgba(4, 37, 26,0.05)">
        <div style="width:48px;height:48px;border-radius:50%;background:#fdecea;color:${statusColor};display:inline-flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:16px">${p.account_status === 'rejected' ? '✕' : '⏳'}</div>
        <h1 style="font:700 20px Inter,system-ui,sans-serif;color:#04251a;margin:0 0 8px 0">Account ${status}</h1>
        <p style="color:#5f6b60;font-size:14px;line-height:1.5;margin:0 0 22px 0">${p.account_status === 'rejected'
          ? 'Your account has been disabled by the LandLink administrator. You cannot access the member dashboard until this is resolved.'
          : 'Your account is pending approval by the LandLink administrator. Please wait before accessing the member dashboard.'
        }</p>
        <button id="account-status-logout" style="background:#04251a;color:#fff;border:none;border-radius:10px;padding:12px 24px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;width:100%">Log out</button>
       </div>
      </div>
     `;
     document.querySelector('#account-status-logout').onclick=async()=>{await sb.auth.signOut();location.href='login.html';};return null;
    }
   return {user:u,profile:p};
  }catch(e){alert(e.message);return null;}
 };
 window.llLogout=async()=>{if(sb)await sb.auth.signOut();location.href='index.html';};
window.$t=(sel,text)=>{const el=document.querySelector(sel);if(el)el.textContent=text;};
window.togglePw=function(btn){const input=btn.previousElementSibling;const isPassword=input.type==='password';input.type=isPassword?'text':'password';const open=btn.querySelector('.eye-open');const closed=btn.querySelector('.eye-closed');if(open)open.style.display=isPassword?'none':'block';if(closed)closed.style.display=isPassword?'block':'none';};document.addEventListener('click',e=>{if(!e.target.closest('.menu-toggle')&&!e.target.closest('nav')){document.querySelectorAll('nav').forEach(n=>n.classList.remove('open'));}});document.querySelectorAll('nav a,nav button:not(.menu-toggle)').forEach(el=>el.addEventListener('click',()=>{document.querySelectorAll('nav').forEach(n=>n.classList.remove('open'));}));
})();
