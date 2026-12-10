import { esc, val, toast } from './utils.js';

export const BD_DIVISIONS = {
  'Dhaka': ['Dhaka', 'Gazipur', 'Narayanganj', 'Narsingdi', 'Tangail', 'Munshiganj', 'Manikganj', 'Faridpur', 'Gopalganj', 'Kishoreganj', 'Madaripur', 'Rajbari', 'Shariatpur'],
  'Chattogram': ['Chattogram', "Cox's Bazar", 'Cumilla', 'Brahmanbaria', 'Chandpur', 'Feni', 'Noakhali', 'Lakshmipur', 'Rangamati', 'Bandarban', 'Khagrachhari'],
  'Rajshahi': ['Rajshahi', 'Bogura', 'Pabna', 'Sirajganj', 'Natore', 'Naogaon', 'Chapainawabganj', 'Joypurhat'],
  'Khulna': ['Khulna', 'Jashore', 'Satkhira', 'Kushtia', 'Jhenaidah', 'Bagerhat', 'Chuadanga', 'Magura', 'Meherpur', 'Narail'],
  'Sylhet': ['Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'],
  'Barishal': ['Barishal', 'Patuakhali', 'Bhola', 'Pirojpur', 'Barguna', 'Jhalokati'],
  'Rangpur': ['Rangpur', 'Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari', 'Panchagarh', 'Thakurgaon'],
  'Mymensingh': ['Mymensingh', 'Jamalpur', 'Netrokona', 'Sherpur']
};

export const BD_AREAS = {
  'Dhaka': ['Mirpur-1', 'Mirpur-2', 'Mirpur-10', 'Mirpur-11', 'Mirpur-12', 'Mirpur DOHS', 'Uttara Sector 1-7', 'Uttara Sector 8-14', 'Dhanmondi', 'Mohammadpur', 'Gulshan', 'Banani', 'Bashundhara R/A', 'Badda', 'Rampura', 'Khilgaon', 'Malibagh', 'Motijheel', 'Farmgate', 'Tejgaon', 'Lalbagh', 'Old Dhaka', 'Jatrabari', 'Wari', 'Shyamoli', 'Kallyanpur', 'Savar', 'Keraniganj', 'Online'],
  'Gazipur': ['Tongi', 'Joydebpur', 'Board Bazar', 'Konabari', 'Gazipur Sadar', 'Kaliakair', 'Sreepur', 'Online'],
  'Narayanganj': ['Chashara', 'Fatullah', 'Siddhirganj', 'Narayanganj Sadar', 'Rupganj', 'Sonargaon', 'Bandar', 'Online'],
  'Narsingdi': ['Narsingdi Sadar', 'Madhabdi', 'Shibpur', 'Raipura', 'Palash', 'Ghorashal', 'Belabo', 'Monohardi', 'Online'],
  'Chattogram': ['Agrabad', 'GEC Circle', 'Nasirabad', 'Panchlaish', 'Halishahar', 'Khulshi', 'Kotwali', 'Chawkbazar', 'Patenga', 'Muradpur', 'Bahaddarhat', 'Online'],
  'Cumilla': ['Kandirpar', 'Cumilla Sadar', 'Tomson Bridge', 'Cantonment', 'Laksam', 'Daudkandi', 'Online'],
  'Sylhet': ['Zindabazar', 'Amberkhana', 'Shahjalal Uposhohor', 'Subidbazar', 'Tilagor', 'Mirabazar', 'Sylhet Sadar', 'Online'],
  'Rajshahi': ['Shaheb Bazar', 'Kazla', 'Motihar', 'Talaimari', 'Uposhohor', 'Rajshahi Sadar', 'Online'],
  'Khulna': ['Sonadanga', 'Shib Bari', 'Khalishpur', 'Daulatpur', 'Nirala', 'Khulna Sadar', 'Online'],
  'Mymensingh': ['Town Hall', 'Charpara', 'Ganginarpar', 'Maskanda', 'Mymensingh Sadar', 'Online'],
  'Bogura': ['Satmatha', 'Bogura Sadar', 'Sherpur', 'Online'],
  'Barishal': ['Sadar Road', 'Nathullabad', 'Rupatali', 'Barishal Sadar', 'Online'],
  'Rangpur': ['Jahaj Company More', 'Lalbagh', 'Dhap', 'Rangpur Sadar', 'Online']
};

export function parseLoc(str) {
  const parts = String(str || '').split(',').map(x => x.trim()).filter(Boolean);
  let div = '', dist = '', area = '';
  for (const p of parts) {
    if (BD_DIVISIONS[p]) { div = p; continue; }
    for (const [dName, dList] of Object.entries(BD_DIVISIONS)) {
      if (dList.includes(p)) { dist = p; if (!div) div = dName; }
    }
  }
  const rest = parts.filter(p => p !== div && p !== dist);
  area = rest.join(', ');
  return { div, dist, area };
}

export function buildLocPicker(prefix, currentVal, label = 'Location (Division → District → Area)') {
  const { div, dist, area } = parseLoc(currentVal);
  const divs = Object.keys(BD_DIVISIONS);
  const dists = div ? (BD_DIVISIONS[div] || []) : [];
  const areas = dist ? (BD_AREAS[dist] || [dist + ' Sadar', 'Online']) : [];
  const isCustom = area && !areas.includes(area);
  return `<div class="loc-box">
    <div class="loc-head">
      <label style="margin:0">${esc(label)}</label>
      <button type="button" class="btn sm ghost" onclick="detectGPS('${prefix}')">📍 Use Current Location</button>
    </div>
    <div class="grid3">
      <select id="${prefix}_div" onchange="onDivChange('${prefix}')" style="margin:0">
        <option value="">Division</option>
        ${divs.map(d => `<option value="${esc(d)}" ${d === div ? 'selected' : ''}>${esc(d)}</option>`).join('')}
      </select>
      <select id="${prefix}_dist" onchange="onDistChange('${prefix}')" style="margin:0">
        <option value="">District</option>
        ${dists.map(d => `<option value="${esc(d)}" ${d === dist ? 'selected' : ''}>${esc(d)}</option>`).join('')}
      </select>
      <select id="${prefix}_area" onchange="onAreaChange('${prefix}')" style="margin:0">
        <option value="">Area / Thana</option>
        ${areas.map(a => `<option value="${esc(a)}" ${a === area ? 'selected' : ''}>${esc(a)}</option>`).join('')}
        <option value="__other__" ${isCustom ? 'selected' : ''}>Other (Type Area)</option>
      </select>
    </div>
    <input id="${prefix}_custom" placeholder="Specific area / road / house (optional)" value="${esc(isCustom ? area : '')}" style="margin:8px 0 0;${isCustom ? '' : 'display:none'}">
  </div>`;
}

export function onDivChange(p) {
  const div = val(p + '_div');
  const distEl = document.getElementById(p + '_dist');
  const areaEl = document.getElementById(p + '_area');
  const dists = div ? (BD_DIVISIONS[div] || []) : [];
  distEl.innerHTML = '<option value="">District</option>' + dists.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
  areaEl.innerHTML = '<option value="">Area / Thana</option><option value="__other__">Other (Type Area)</option>';
  const cus = document.getElementById(p + '_custom');
  if (cus) cus.style.display = 'none';
}

export function onDistChange(p) {
  const dist = val(p + '_dist');
  const areaEl = document.getElementById(p + '_area');
  const areas = dist ? (BD_AREAS[dist] || [dist + ' Sadar', 'Online']) : [];
  areaEl.innerHTML = '<option value="">Area / Thana</option>' + areas.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('') + '<option value="__other__">Other (Type Area)</option>';
}

export function onAreaChange(p) {
  const a = val(p + '_area');
  const cus = document.getElementById(p + '_custom');
  if (cus) cus.style.display = a === '__other__' ? 'block' : 'none';
}

export function readLocPicker(p) {
  const div = val(p + '_div'), dist = val(p + '_dist'), aSel = val(p + '_area'), cus = val(p + '_custom');
  const area = aSel === '__other__' ? cus : aSel;
  return [area, dist, div].filter(Boolean).join(', ');
}

export async function detectGPS(p) {
  if (!navigator.geolocation) return toast('GPS not supported on this browser', 'bad');
  toast('Detecting your location...');
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&accept-language=en`);
      const d = await r.json();
      const addr = d.address || {};
      const areaName = addr.suburb || addr.neighbourhood || addr.quarter || addr.town || addr.village || addr.city_district || '';
      const rawState = (addr.state || '').replace(' Division', '');
      const rawDist = (addr.state_district || addr.city || addr.county || '').replace(' District', '');
      const divMatch = Object.keys(BD_DIVISIONS).find(x => rawState.toLowerCase().includes(x.toLowerCase())) || 'Dhaka';
      document.getElementById(p + '_div').value = divMatch;
      onDivChange(p);
      const distMatch = (BD_DIVISIONS[divMatch] || []).find(x => rawDist.toLowerCase().includes(x.toLowerCase())) || (BD_DIVISIONS[divMatch] || [])[0] || '';
      if (distMatch) { document.getElementById(p + '_dist').value = distMatch; onDistChange(p); }
      const areaEl = document.getElementById(p + '_area');
      const areas = BD_AREAS[distMatch] || [];
      const exactArea = areas.find(x => areaName && x.toLowerCase().includes(areaName.toLowerCase()));
      if (exactArea) { areaEl.value = exactArea; onAreaChange(p); }
      else if (areaName) { areaEl.value = '__other__'; onAreaChange(p); document.getElementById(p + '_custom').value = areaName; }
      toast('Location detected: ' + (areaName || distMatch), 'ok');
    } catch (e) { toast('Could not auto-fill address; please select manually', 'bad'); }
  }, () => toast('Location permission denied', 'bad'), { timeout: 8000 });
}
