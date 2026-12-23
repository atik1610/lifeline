import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const base='https://raw.githubusercontent.com/nuhil/bangladesh-geocode/master';
async function getFile(path){const response=await fetch(`${base}/${path}`);if(!response.ok)throw new Error(`Could not fetch ${path}: HTTP ${response.status}`);return response.json()}
const unwrap=payload=>payload.find(item=>item.type==='table')?.data;
const [districtPayload,upazilaPayload]=await Promise.all([getFile('districts/districts.json'),getFile('upazilas/upazilas.json')]);
const districts=unwrap(districtPayload),upazilas=unwrap(upazilaPayload);
if(!districts?.length||!upazilas?.length)throw new Error('The upstream location data format changed; no local files were updated.');
const districtNames=new Map(districts.map(d=>[String(d.id),d.name]));
const locations={};for(const district of districts)locations[district.name]=[];
for(const upazila of upazilas){const name=districtNames.get(String(upazila.district_id));if(name)locations[name].push(upazila.name)}
for(const names of Object.values(locations))names.sort((a,b)=>a.localeCompare(b));
const output=resolve('client/app/locations.json');await writeFile(output,JSON.stringify(locations,null,2)+'\n','utf8');
console.log(`Saved ${districts.length} districts and ${upazilas.length} upazilas to ${output}`);
