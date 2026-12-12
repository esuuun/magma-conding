import { Router } from 'express';
import { config } from '../config.js';

export const widgetRouter = Router();

widgetRouter.get('/widget.js', (req, res) => {
  const origin = config.PUBLIC_BASE_URL;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(`(function(){
  var s = document.currentScript;
  if (!s || !s.parentElement) return;
  var route = s.getAttribute('data-route') || 'mar-koto-baru';
  var climbDate = s.getAttribute('data-climb-date') || '';
  var bookingId = s.getAttribute('data-booking') || '';
  var iframe = document.createElement('iframe');
  iframe.src = '${origin}/widget/' + encodeURIComponent(route) + '?climb_date=' + encodeURIComponent(climbDate) + '&booking_id=' + encodeURIComponent(bookingId);
  iframe.style.cssText = 'width:100%;min-height:360px;border:0;border-radius:16px;background:transparent;';
  iframe.title = 'GARIS Widget Izin Pendakian';
  s.parentElement.appendChild(iframe);
})();`);
});
