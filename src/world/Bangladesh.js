// Distances and connections refer to the game world.
export const divisions = [
  ['dhaka','Dhaka','ঢাকা','Buriganga','বুড়িগঙ্গা',1,'Shaheed Minar','শহীদ মিনার',
   ['Shahbag','Tejgaon','Ramna','Sadarghat','Uttara'],['শাহবাগ','তেজগাঁও','রমনা','সদরঘাট','উত্তরা'],'Kazi Nazrul Islam Ave','Metro rail · Old Dhaka',-960],
  ['chattogram','Chattogram','চট্টগ্রাম','Karnaphuli','কর্ণফুলী',.84,'Port cranes','বন্দর',
   ['Agrabad','Port Area','Foy’s Lake','Patenga','GEC Circle'],['আগ্রাবাদ','বন্দর','ফয়েজ লেক','পতেঙ্গা','জিইসি মোড়'],'Sheikh Mujib Road','Port cranes · Hills',1120],
  ['rajshahi','Rajshahi','রাজশাহী','Padma','পদ্মা',.54,'Silk market','রেশম বাজার',
   ['Shaheb Bazar','BSCIC','Mango groves','T-Badh','Boalia'],['সাহেব বাজার','বিসিক','আমবাগান','টি বাঁধ','বোয়ালিয়া'],'Station Road','Silk shops · Mango groves',-1280],
  ['khulna','Khulna','খুলনা','Rupsha','রূপসা',.64,'River shipyard','জাহাজ নির্মাণ ঘাট',
   ['Shibbari','Khalishpur','Mangrove edge','Rupsha Ghat','Daulatpur'],['শিববাড়ি','খালিশপুর','ম্যানগ্রোভ','রূপসা ঘাট','দৌলতপুর'],'Khan Jahan Ali Road','Shipyards · Mangroves',-320],
  ['sylhet','Sylhet','সিলেট','Surma','সুরমা',.47,'Ali Amjad’s Clock','আলী আমজদের ঘড়ি',
   ['Zindabazar','Kadamtali','Tea gardens','Keane Bridge','Ambarkhana'],['জিন্দাবাজার','কদমতলী','চা বাগান','কিন ব্রিজ','আম্বরখানা'],'Zindabazar Road','Clock tower · Tea hills',640],
  ['barishal','Barishal','বরিশাল','Kirtankhola','কীর্তনখোলা',.37,'Launch terminal','লঞ্চঘাট',
   ['Sadar Road','Rupatali','Guava orchards','Band Road','Nathullabad'],['সদর রোড','রূপাতলী','পেয়ারা বাগান','বান্দ রোড','নথুল্লাবাদ'],'Sadar Road','River launches · Orchards',-1440],
  ['rangpur','Rangpur','রংপুর','Ghaghat','ঘাঘট',.33,'Tajhat Palace','তাজহাট জমিদারবাড়ি',
   ['Jahaj Company','Satmatha','Northern fields','Ghaghat bank','Dhap'],['জাহাজ কোম্পানি','সাতমাথা','ফসলের মাঠ','ঘাঘট পাড়','ধাপ'],'Station Road','Palace gardens · Farmland',-800],
  ['mymensingh','Mymensingh','ময়মনসিংহ','Old Brahmaputra','পুরাতন ব্রহ্মপুত্র',.43,'Shashi Lodge','শশী লজ',
   ['Ganginarpar','Patgudam','Botanical garden','Circuit House','Town Hall'],['গাঙ্গিনারপাড়','পাটগুদাম','উদ্ভিদ উদ্যান','সার্কিট হাউস','টাউন হল'],'C K Ghosh Road','Garden lodge · River parks',800],
].map(([id,name,bn,river,riverBn,density,landmark,landmarkBn,districts,local,road,tag,bridge],i)=>({
  id,name,bn,river,riverBn,density,landmark,landmarkBn,districts,local,road,tag,bridge,seed:73+97*i,
}))
export let city = divisions[0]
export let districts = city.districts
export function selectCity(id){
  city = divisions.find(c=>c.id===id) || divisions[0]
  districts = city.districts
  return city
}
export const avenue = (k) => k===0 || Math.abs(k)===640 || Math.abs(k)===1600 ||
  Math.abs(Math.sin(k*.083 + city.seed)) < .2 + city.density*.55
// The cross-river races share central crossings. Other junctions terminate at the quay.
export function streetOpen(x,z,alongX){
  if(z<1120) return true
  if(alongX) return z!==1280 || (x>=-640 && x<960)
  if(z>=1440) return [-1600,0,320,1280,1600,city.bridge].includes(x)
  return [-1600,-640,0,320,960,1280,1600,city.bridge].includes(x)
}
export const junction = (x,z)=>z!==1280 || (x>=-640 && x<=960) || streetOpen(x,z,false)
