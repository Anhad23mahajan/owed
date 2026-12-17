// Each anchor lives on the actual page. Showing a step never invokes the control.
export const steps = [
  ['demo','demo','[data-go="demo"]','Demo cases',
    'Explore a failed UPI payment and a delayed loan document return using fictional records. This preview won’t contact either bank.'],
  ['check','demo','[data-go="check"]','Check what they owe me',
    'Choose “Allow once” separately for each bank. Each receives only its own reference. You can decline either check and keep the other result.'],
  ['scenario','demo','[data-go="scenario"]','Change scenario',
    'Try “Lost documents” to see why the bank gets more time. Choose “Check records” to request the new example.'],
  ['detail','demo','.card [data-go="detail"]','View breakdown',
    'See the deadline, late days and daily rate behind each estimate. You can also read the RBI rule or prepare a draft to review.'],
  ['personal','personal','[data-go="personal"]','My cases',
    'Switch here to check your own dates without connecting a bank. Your cases stay in this tab and clear when you reload.'],
  ['add','personal','[data-go="add"]','Add a case',
    'Choose the type of delay and enter the dates. Count only compensation already paid, leaving out the original payment.'],
  ['describe','personal','.section [data-go="describe"]','Describe a delay',
    'Prefer to type what happened? Leave out account numbers. Check the suggested dates and fill in any missing details before saving.'],
  ['rules','rules','nav [href="#rules"]','RBI rules',
    'Compare deadlines and daily rates, or open the official guidance. “Check dates” helps you work out when you can escalate a complaint.'],
  ['activity','activity','nav [href="#activity"]','Activity',
    'Review permission decisions and bank checks in this tab. Finish to return to where you started. You can replay the tour from “How to use”.']
];

const margin = 12, gap = 22;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// Leave the control uncovered. On short screens a side placement or a
// scrollable panel keeps the navigation reachable in landscape.
export function placement(rect, width, height, vw, vh) {
  const room = {
    below: vh - rect.bottom - gap - margin,
    above: rect.top - gap - margin,
    right: vw - rect.right - gap - margin,
    left: rect.left - gap - margin
  };
  const side = room.below >= height ? 'below' : room.above >= height ? 'above' :
    room.right >= width ? 'right' : room.left >= width ? 'left' :
    room.below >= room.above ? 'below' : 'above';
  const vertical = side === 'above' || side === 'below';
  const limit = Math.max(0, vertical ? room[side] : vh - 2*margin);
  const h = Math.min(height,limit);
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  const left = vertical ? clamp(cx-width/2,margin,vw-width-margin) :
    side === 'right' ? rect.right+gap : rect.left-width-gap;
  const top = vertical ? (side === 'below' ? rect.bottom+gap : rect.top-gap-h)
    : clamp(cy-h/2,margin,vh-h-margin);
  const tip = vertical ? clamp(cx-left,22,width-22) : clamp(cy-top,22,h-22);
  return {side,left,top,tip,limit};
}

export function installTour({render, isBusy}) {
  const $ = s => document.querySelector(s);
  const menu = $('#guide-menu'), launcher = $('#guide-button'), tour = $('#tour');
  const ring = $('.tour-ring'), bubble = $('.tour-bubble'), panel = $('.tour-panel');
  const next = $('[data-tour="next"]'), back = $('[data-tour="back"]');
  let index = -1, target, initialScroll, fromNotice, frame;

  function position(){
    if (!tour.open || !target) return;
    const vw = tour.clientWidth, vh = tour.clientHeight;
    const width = bubble.offsetWidth, height = panel.scrollHeight;
    let rect = target.getBoundingClientRect();
    // Scroll only when the control or the panel would otherwise be cut off.
    const pad = Math.min(42, vh * .09);
    const offset = rect.top < pad ? rect.top-pad :
      rect.bottom > vh-pad ? rect.bottom-vh+pad : 0;
    if (offset) {
      window.scrollBy({top:offset,behavior:'instant'});
      rect = target.getBoundingClientRect();
    }
    let pos = placement(rect,width,height,vw,vh);
    if (pos.limit < height && ['above','below'].includes(pos.side)) {
      const y = pos.side==='below' ? pad : vh-pad-rect.height;
      window.scrollBy({top:rect.top-y,behavior:'instant'});
      rect = target.getBoundingClientRect();
      pos = placement(rect,width,height,vw,vh);
    }
    const px = n => n+'px';
    Object.assign(ring.style,{left:px(rect.left-5),top:px(rect.top-5),
      width:px(rect.width+10),height:px(rect.height+10)});
    bubble.dataset.side = pos.side;
    bubble.style.setProperty('--tip',px(pos.tip));
    Object.assign(bubble.style,{top:px(pos.top),left:px(pos.left)});
    panel.style.maxHeight = px(pos.limit);
  }

  function schedule(){
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }
  const observer = new ResizeObserver(schedule);

  function stop(restore = true){
    if (index < 0) return;
    index = -1;
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',schedule);
    window.removeEventListener('scroll',schedule);
    window.visualViewport?.removeEventListener('resize',schedule);
    target = null;
    tour.close();
    if (restore) {
      render();
      window.scrollTo({top:initialScroll,behavior:'instant'});
      const origin = fromNotice && $('#main [data-go="tour"]');
      (origin || launcher).focus({preventScroll:true});
    }
  }

  function show(i){
    if (i>=steps.length) return stop();
    if (i<0) return;
    const [,page,selector,title,copy] = steps[i];
    observer.disconnect();
    if (steps[index]?.[1]!==page) render(page);
    index=i;
    target=$(selector);
    if (!target) return stop();
    const last = i===steps.length-1;
    $('#tour-step').textContent='Step '+(i+1)+' of '+steps.length;
    $('.tour-track span').style.width=(i+1)*100/steps.length+'%';
    $('#tour-title').textContent=title;
    $('#tour-copy').textContent=copy;
    next.textContent=last?'Finish':'Next';
    back.hidden=i===0;
    $('[data-tour="skip"]').hidden=last;
    if (!tour.open) tour.showModal();
    panel.scrollTop=0;
    if (document.activeElement!==back || back.hidden) next.focus({preventScroll:true});
    position();
    observer.observe(target);
    observer.observe($('.tour-info'));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      bubble.animate([{opacity:.55,transform:'scale(.98)'},{opacity:1,transform:'scale(1)'}],{duration:155,easing:'ease-out'});
  }

  function start(id,trigger){
    const i = steps.findIndex(step=>step[0]===id);
    if (i<0 || isBusy() || tour.open) return;
    initialScroll=window.scrollY;
    fromNotice=!!trigger?.closest('#main');
    window.addEventListener('resize',schedule);
    window.addEventListener('scroll',schedule,{passive:true});
    window.visualViewport?.addEventListener('resize',schedule);
    show(i);
  }

  menu.addEventListener('beforetoggle',e=>{
    if(e.newState!=='open') return;
    const wait=isBusy();
    $('#guide-wait').hidden=!wait;
    menu.querySelectorAll('[data-tour-start]').forEach(b=>b.disabled=wait);
  });
  menu.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button || button.disabled) return;
    menu.hidePopover();
    launcher.focus({preventScroll:true});
    if(button.dataset.tourStart) start(button.dataset.tourStart,button);
  });
  // A popover is fixed to the viewport. Dismiss if its anchor scrolls away.
  window.addEventListener('scroll',()=>{
    if(menu.matches(':popover-open') && launcher.getBoundingClientRect().bottom<0) menu.hidePopover();
  },{passive:true});
  tour.addEventListener('cancel',e=>{ e.preventDefault();stop(); });
  tour.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey) return;
    if(!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    show(index+(e.key==='ArrowRight'?1:-1));
  });
  // Only a press that begins on the backdrop ends the tour, not a drag out of its text.
  let pressedOutside=false;
  tour.addEventListener('pointerdown',e=>pressedOutside=e.target===tour);
  tour.addEventListener('click',e=>{
    const action=e.target.closest('[data-tour]')?.dataset.tour;
    if (action==='next') show(index+1);
    else if (action==='back') show(index-1);
    else if (action==='skip'||action==='close'||(e.target===tour&&pressedOutside&&e.detail<2)) stop();
    pressedOutside=false;
  });
  return {start,stop};
}
