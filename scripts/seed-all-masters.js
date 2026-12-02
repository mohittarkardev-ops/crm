/**
 * Comprehensive Master Data Seeder for SecureDrive CRM:
 * 1. All-India RTO Cities across 36 States & UTs (master_cities)
 * 2. Full Manufacturers & Models/Variants from lib/vehicle-catalog.ts (master_manufacturers + vehicle_catalog)
 * 3. Missing Insurance Companies, Logos & Brand Colors (insurers)
 * 4. Standard AddOn Plans & Policy Coverages (master_addon_plans + master_lookups)
 *
 * Run: node scripts/seed-all-masters.js
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const envPath = path.resolve(__dirname, '..', '.env.local');
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const ALL_INDIA_RTOS = [
  // Andaman & Nicobar (AN)
  ['PORT BLAIR', 'AN01', 'Andaman & Nicobar'],
  ['CAR NICOBAR', 'AN02', 'Andaman & Nicobar'],

  // Andhra Pradesh (AP)
  ['SRIKAKULAM', 'AP30', 'Andhra Pradesh'],
  ['VISAKHAPATNAM', 'AP31', 'Andhra Pradesh'],
  ['VIZIANAGARAM', 'AP35', 'Andhra Pradesh'],
  ['KAKINADA', 'AP05', 'Andhra Pradesh'],
  ['RAJAHMUNDRY', 'AP05', 'Andhra Pradesh'],
  ['ELURU', 'AP37', 'Andhra Pradesh'],
  ['VIJAYAWADA', 'AP16', 'Andhra Pradesh'],
  ['GUNTUR', 'AP07', 'Andhra Pradesh'],
  ['ONGOLE', 'AP27', 'Andhra Pradesh'],
  ['NELLORE', 'AP26', 'Andhra Pradesh'],
  ['TIRUPATI', 'AP03', 'Andhra Pradesh'],
  ['CHITTOOR', 'AP03', 'Andhra Pradesh'],
  ['KADAPA', 'AP04', 'Andhra Pradesh'],
  ['ANANTAPUR', 'AP02', 'Andhra Pradesh'],
  ['KURNOOL', 'AP21', 'Andhra Pradesh'],
  ['AMARAVATI', 'AP39', 'Andhra Pradesh'],

  // Arunachal Pradesh (AR)
  ['ITANAGAR', 'AR01', 'Arunachal Pradesh'],
  ['PASIGHAT', 'AR09', 'Arunachal Pradesh'],
  ['TAWANG', 'AR14', 'Arunachal Pradesh'],

  // Assam (AS)
  ['GUWAHATI', 'AS01', 'Assam'],
  ['NAGAON', 'AS02', 'Assam'],
  ['JORHAT', 'AS03', 'Assam'],
  ['SIVASAGAR', 'AS04', 'Assam'],
  ['DIBRUGARH', 'AS06', 'Assam'],
  ['TINSUKIA', 'AS23', 'Assam'],
  ['SILCHAR', 'AS11', 'Assam'],
  ['TEZPUR', 'AS12', 'Assam'],
  ['BONGAIGAON', 'AS19', 'Assam'],

  // Bihar (BR)
  ['PATNA', 'BR01', 'Bihar'],
  ['GAYA', 'BR02', 'Bihar'],
  ['BHOJPUR (ARRAH)', 'BR03', 'Bihar'],
  ['CHAPRA', 'BR04', 'Bihar'],
  ['MOTIHARI', 'BR05', 'Bihar'],
  ['MUZAFFARPUR', 'BR06', 'Bihar'],
  ['DARBHANGA', 'BR07', 'Bihar'],
  ['BHAGALPUR', 'BR10', 'Bihar'],
  ['PURNIA', 'BR11', 'Bihar'],
  ['BEGUSARAI', 'BR09', 'Bihar'],
  ['SAMASTIPUR', 'BR33', 'Bihar'],

  // Chandigarh (CH)
  ['CHANDIGARH', 'CH01', 'Chandigarh'],

  // Chhattisgarh (CG)
  ['RAIPUR', 'CG04', 'Chhattisgarh'],
  ['DURG / BHILAI', 'CG07', 'Chhattisgarh'],
  ['RAJNANDGAON', 'CG08', 'Chhattisgarh'],
  ['BILASPUR', 'CG10', 'Chhattisgarh'],
  ['KORBA', 'CG12', 'Chhattisgarh'],
  ['RAIGARH', 'CG13', 'Chhattisgarh'],
  ['AMBIKAPUR', 'CG15', 'Chhattisgarh'],
  ['JAGDALPUR', 'CG17', 'Chhattisgarh'],

  // Dadra & Nagar Haveli and Daman & Diu (DD)
  ['DAMAN', 'DD03', 'Dadra & Nagar Haveli and Daman & Diu'],
  ['DIU', 'DD02', 'Dadra & Nagar Haveli and Daman & Diu'],
  ['SILVASSA', 'DD01', 'Dadra & Nagar Haveli and Daman & Diu'],

  // Delhi (DL)
  ['NORTH DELHI (MALL ROAD)', 'DL01', 'Delhi'],
  ['NEW DELHI (TILAK MARG)', 'DL02', 'Delhi'],
  ['SOUTH DELHI (SHEIKH SARAI)', 'DL03', 'Delhi'],
  ['WEST DELHI (JANAKPURI)', 'DL04', 'Delhi'],
  ['NORTH EAST DELHI (LONI ROAD)', 'DL05', 'Delhi'],
  ['CENTRAL DELHI (SARAI KALE KHAN)', 'DL06', 'Delhi'],
  ['EAST DELHI (MAYUR VIHAR)', 'DL07', 'Delhi'],
  ['NORTH WEST DELHI (WAZIRPUR)', 'DL08', 'Delhi'],
  ['SOUTH WEST DELHI (DWARKA)', 'DL09', 'Delhi'],
  ['WEST DELHI II (RAJA GARDEN)', 'DL10', 'Delhi'],
  ['ROHINI', 'DL11', 'Delhi'],
  ['VASANT VIHAR', 'DL12', 'Delhi'],
  ['SURAJMAL VIHAR', 'DL13', 'Delhi'],

  // Goa (GA)
  ['PANAJI', 'GA07', 'Goa'],
  ['MARGAO', 'GA08', 'Goa'],
  ['MAPUSA', 'GA03', 'Goa'],
  ['PONDA', 'GA05', 'Goa'],
  ['VASCO DA GAMA', 'GA06', 'Goa'],

  // Gujarat (GJ)
  ['AHMEDABAD', 'GJ01', 'Gujarat'],
  ['MAHESANA', 'GJ02', 'Gujarat'],
  ['RAJKOT', 'GJ03', 'Gujarat'],
  ['BHAVNAGAR', 'GJ04', 'Gujarat'],
  ['SURAT', 'GJ05', 'Gujarat'],
  ['VADODARA', 'GJ06', 'Gujarat'],
  ['NADIAD', 'GJ07', 'Gujarat'],
  ['PALANPUR', 'GJ08', 'Gujarat'],
  ['HIMATNAGAR', 'GJ09', 'Gujarat'],
  ['JAMNAGAR', 'GJ10', 'Gujarat'],
  ['JUNAGADH', 'GJ11', 'Gujarat'],
  ['BHUJ', 'GJ12', 'Gujarat'],
  ['SURENDRANAGAR', 'GJ13', 'Gujarat'],
  ['AMRELI', 'GJ14', 'Gujarat'],
  ['VALSAD', 'GJ15', 'Gujarat'],
  ['BHARUCH', 'GJ16', 'Gujarat'],
  ['GODHRA', 'GJ17', 'Gujarat'],
  ['GANDHINAGAR', 'GJ18', 'Gujarat'],
  ['BARDOLI', 'GJ19', 'Gujarat'],
  ['DAHOD', 'GJ20', 'Gujarat'],
  ['NAVSARI', 'GJ21', 'Gujarat'],
  ['RAJPIPLA', 'GJ22', 'Gujarat'],
  ['ANAND', 'GJ23', 'Gujarat'],
  ['PATAN', 'GJ24', 'Gujarat'],
  ['PORBANDAR', 'GJ25', 'Gujarat'],
  ['VYARA', 'GJ26', 'Gujarat'],
  ['AHMEDABAD EAST', 'GJ27', 'Gujarat'],
  ['SURAT WEST', 'GJ28', 'Gujarat'],
  ['VADODARA RURAL', 'GJ29', 'Gujarat'],
  ['AHWA (DANG)', 'GJ30', 'Gujarat'],
  ['MODASA', 'GJ31', 'Gujarat'],
  ['VERAVAL', 'GJ32', 'Gujarat'],
  ['BOTAD', 'GJ33', 'Gujarat'],
  ['CHHOTA UDEPUR', 'GJ34', 'Gujarat'],
  ['LUNAWADA', 'GJ35', 'Gujarat'],
  ['MORBI', 'GJ36', 'Gujarat'],
  ['KHAMBHALIA', 'GJ37', 'Gujarat'],
  ['BAVLA', 'GJ38', 'Gujarat'],

  // Haryana (HR)
  ['AMBALA', 'HR01', 'Haryana'],
  ['YAMUNANAGAR', 'HR02', 'Haryana'],
  ['PANCHKULA', 'HR03', 'Haryana'],
  ['KARNAL', 'HR05', 'Haryana'],
  ['PANIPAT', 'HR06', 'Haryana'],
  ['KURUKSHETRA', 'HR07', 'Haryana'],
  ['KAITHAL', 'HR08', 'Haryana'],
  ['SONIPAT', 'HR10', 'Haryana'],
  ['ROHTAK', 'HR12', 'Haryana'],
  ['JHAJJAR', 'HR14', 'Haryana'],
  ['BHIWANI', 'HR16', 'Haryana'],
  ['HISAR', 'HR20', 'Haryana'],
  ['SIRSA', 'HR24', 'Haryana'],
  ['GURUGRAM', 'HR26', 'Haryana'],
  ['FARIDABAD', 'HR29', 'Haryana'],
  ['REWARI', 'HR36', 'Haryana'],
  ['PALWAL', 'HR30', 'Haryana'],
  ['BADSHAHPUR', 'HR98', 'Haryana'],

  // Himachal Pradesh (HP)
  ['SHIMLA', 'HP03', 'Himachal Pradesh'],
  ['SOLAN', 'HP14', 'Himachal Pradesh'],
  ['MANDI', 'HP33', 'Himachal Pradesh'],
  ['DHARAMSHALA (KANGRA)', 'HP39', 'Himachal Pradesh'],
  ['HAMIRPUR', 'HP22', 'Himachal Pradesh'],
  ['UNA', 'HP20', 'Himachal Pradesh'],
  ['KULLU', 'HP34', 'Himachal Pradesh'],
  ['BILASPUR HP', 'HP24', 'Himachal Pradesh'],

  // Jammu & Kashmir (JK)
  ['SRINAGAR', 'JK01', 'Jammu & Kashmir'],
  ['JAMMU', 'JK02', 'Jammu & Kashmir'],
  ['ANANTNAG', 'JK03', 'Jammu & Kashmir'],
  ['UDHAMPUR', 'JK14', 'Jammu & Kashmir'],
  ['KATHUA', 'JK08', 'Jammu & Kashmir'],

  // Jharkhand (JH)
  ['RANCHI', 'JH01', 'Jharkhand'],
  ['HAZARIBAGH', 'JH02', 'Jharkhand'],
  ['JAMSHEDPUR', 'JH05', 'Jharkhand'],
  ['BOKARO', 'JH09', 'Jharkhand'],
  ['DHANBAD', 'JH10', 'Jharkhand'],
  ['DEOGHAR', 'JH15', 'Jharkhand'],

  // Karnataka (KA)
  ['BENGALURU CENTRAL', 'KA01', 'Karnataka'],
  ['BENGALURU WEST', 'KA02', 'Karnataka'],
  ['BENGALURU EAST', 'KA03', 'Karnataka'],
  ['BENGALURU NORTH', 'KA04', 'Karnataka'],
  ['BENGALURU SOUTH', 'KA05', 'Karnataka'],
  ['TUMKUR', 'KA06', 'Karnataka'],
  ['MYSURU WEST', 'KA09', 'Karnataka'],
  ['MYSURU EAST', 'KA55', 'Karnataka'],
  ['BELAGAVI', 'KA22', 'Karnataka'],
  ['HUBBALLI', 'KA25', 'Karnataka'],
  ['DHARWAD', 'KA25', 'Karnataka'],
  ['BALLARI', 'KA34', 'Karnataka'],
  ['MANGALURU', 'KA19', 'Karnataka'],
  ['UDUPI', 'KA20', 'Karnataka'],
  ['SHIVAMOGGA', 'KA14', 'Karnataka'],
  ['DAVANAGERE', 'KA17', 'Karnataka'],
  ['KALABURAGI', 'KA32', 'Karnataka'],
  ['VIJAYAPURA', 'KA28', 'Karnataka'],
  ['YELAHANKA', 'KA50', 'Karnataka'],
  ['ELECTRONIC CITY', 'KA51', 'Karnataka'],
  ['KR PURAM', 'KA53', 'Karnataka'],

  // Kerala (KL)
  ['THIRUVANANTHAPURAM', 'KL01', 'Kerala'],
  ['KOLLAM', 'KL02', 'Kerala'],
  ['PATHANAMTHITTA', 'KL03', 'Kerala'],
  ['ALAPPUZHA', 'KL04', 'Kerala'],
  ['KOTTAYAM', 'KL05', 'Kerala'],
  ['IDUKKI', 'KL06', 'Kerala'],
  ['ERNAKULAM (KOCHI)', 'KL07', 'Kerala'],
  ['THRISSUR', 'KL08', 'Kerala'],
  ['PALAKKAD', 'KL09', 'Kerala'],
  ['MALAPPURAM', 'KL10', 'Kerala'],
  ['KOZHIKODE', 'KL11', 'Kerala'],
  ['WAYANAD', 'KL12', 'Kerala'],
  ['KANNUR', 'KL13', 'Kerala'],
  ['KASARAGOD', 'KL14', 'Kerala'],

  // Ladakh (LA)
  ['KARGIL', 'LA01', 'Ladakh'],
  ['LEH', 'LA02', 'Ladakh'],

  // Lakshadweep (LD)
  ['KAVARATTI', 'LD01', 'Lakshadweep'],

  // Madhya Pradesh (MP)
  ['BHOPAL', 'MP04', 'Madhya Pradesh'],
  ['GWALIOR', 'MP07', 'Madhya Pradesh'],
  ['INDORE', 'MP09', 'Madhya Pradesh'],
  ['UJJAIN', 'MP13', 'Madhya Pradesh'],
  ['SAGAR', 'MP15', 'Madhya Pradesh'],
  ['REWA', 'MP17', 'Madhya Pradesh'],
  ['SATNA', 'MP19', 'Madhya Pradesh'],
  ['JABALPUR', 'MP20', 'Madhya Pradesh'],
  ['RATLAM', 'MP43', 'Madhya Pradesh'],
  ['DEWAS', 'MP41', 'Madhya Pradesh'],
  ['CHHINDWARA', 'MP28', 'Madhya Pradesh'],

  // Maharashtra (MH)
  ['MUMBAI CENTRAL (TARDEO)', 'MH01', 'Maharashtra'],
  ['MUMBAI WEST (ANDHERI)', 'MH02', 'Maharashtra'],
  ['MUMBAI EAST (WADALA)', 'MH03', 'Maharashtra'],
  ['THANE', 'MH04', 'Maharashtra'],
  ['KALYAN', 'MH05', 'Maharashtra'],
  ['RAIGAD (PEN)', 'MH06', 'Maharashtra'],
  ['RATNAGIRI', 'MH08', 'Maharashtra'],
  ['KOLHAPUR', 'MH09', 'Maharashtra'],
  ['SANGLI', 'MH10', 'Maharashtra'],
  ['SATARA', 'MH11', 'Maharashtra'],
  ['PUNE', 'MH12', 'Maharashtra'],
  ['SOLAPUR', 'MH13', 'Maharashtra'],
  ['PIMPRI-CHINCHWAD', 'MH14', 'Maharashtra'],
  ['NASHIK', 'MH15', 'Maharashtra'],
  ['AHMEDNAGAR', 'MH16', 'Maharashtra'],
  ['DHULE', 'MH18', 'Maharashtra'],
  ['JALGAON', 'MH19', 'Maharashtra'],
  ['CHHATRAPATI SAMBHAJINAGAR', 'MH20', 'Maharashtra'],
  ['JALNA', 'MH21', 'Maharashtra'],
  ['NANDED', 'MH26', 'Maharashtra'],
  ['AMRAVATI', 'MH27', 'Maharashtra'],
  ['AKOLA', 'MH30', 'Maharashtra'],
  ['NAGPUR', 'MH31', 'Maharashtra'],
  ['CHANDRAPUR', 'MH34', 'Maharashtra'],
  ['NAVI MUMBAI (VASHI)', 'MH43', 'Maharashtra'],
  ['PANVEL', 'MH46', 'Maharashtra'],
  ['MUMBAI NORTH (BORIVALI)', 'MH47', 'Maharashtra'],
  ['VASAI-VIRAR', 'MH48', 'Maharashtra'],

  // Manipur (MN)
  ['IMPHAL WEST', 'MN01', 'Manipur'],
  ['IMPHAL EAST', 'MN06', 'Manipur'],

  // Meghalaya (ML)
  ['SHILLONG', 'ML05', 'Meghalaya'],
  ['TURA', 'ML08', 'Meghalaya'],

  // Mizoram (MZ)
  ['AIZAWL', 'MZ01', 'Mizoram'],

  // Nagaland (NL)
  ['KOHIMA', 'NL01', 'Nagaland'],
  ['DIMAPUR', 'NL07', 'Nagaland'],

  // Odisha (OD)
  ['BHUBANESWAR', 'OD02', 'Odisha'],
  ['CUTTACK', 'OD05', 'Odisha'],
  ['PURI', 'OD13', 'Odisha'],
  ['ROURKELA', 'OD14', 'Odisha'],
  ['SAMBALPUR', 'OD15', 'Odisha'],
  ['BERHAMPUR (GANJAM)', 'OD07', 'Odisha'],
  ['BALASORE', 'OD01', 'Odisha'],

  // Puducherry (PY)
  ['PUDUCHERRY', 'PY01', 'Puducherry'],
  ['KARAIKAL', 'PY02', 'Puducherry'],

  // Punjab (PB)
  ['AMRITSAR', 'PB02', 'Punjab'],
  ['BATHINDA', 'PB03', 'Punjab'],
  ['FARIDKOT', 'PB04', 'Punjab'],
  ['FEROZEPUR', 'PB05', 'Punjab'],
  ['GURDASPUR', 'PB06', 'Punjab'],
  ['HOSHIARPUR', 'PB07', 'Punjab'],
  ['JALANDHAR', 'PB08', 'Punjab'],
  ['KAPURTHALA', 'PB09', 'Punjab'],
  ['LUDHIANA', 'PB10', 'Punjab'],
  ['PATIALA', 'PB11', 'Punjab'],
  ['SANGRUR', 'PB13', 'Punjab'],
  ['MOGA', 'PB29', 'Punjab'],
  ['MOHALI (SAS NAGAR)', 'PB65', 'Punjab'],

  // Rajasthan (RJ)
  ['AJMER', 'RJ01', 'Rajasthan'],
  ['ALWAR', 'RJ02', 'Rajasthan'],
  ['BANSWARA', 'RJ03', 'Rajasthan'],
  ['BARMER', 'RJ04', 'Rajasthan'],
  ['BHARATPUR', 'RJ05', 'Rajasthan'],
  ['BHILWARA', 'RJ06', 'Rajasthan'],
  ['BIKANER', 'RJ07', 'Rajasthan'],
  ['CHITTORGARH', 'RJ09', 'Rajasthan'],
  ['CHURU', 'RJ10', 'Rajasthan'],
  ['DUNGARPUR', 'RJ12', 'Rajasthan'],
  ['SRI GANGANAGAR', 'RJ13', 'Rajasthan'],
  ['JAIPUR SOUTH', 'RJ14', 'Rajasthan'],
  ['JAISALMER', 'RJ15', 'Rajasthan'],
  ['JHALAWAR', 'RJ17', 'Rajasthan'],
  ['JHUNJHUNU', 'RJ18', 'Rajasthan'],
  ['JODHPUR', 'RJ19', 'Rajasthan'],
  ['KOTA', 'RJ20', 'Rajasthan'],
  ['NAGAUR', 'RJ21', 'Rajasthan'],
  ['PALI', 'RJ22', 'Rajasthan'],
  ['SIKAR', 'RJ23', 'Rajasthan'],
  ['SIROHI', 'RJ24', 'Rajasthan'],
  ['TONK', 'RJ26', 'Rajasthan'],
  ['UDAIPUR', 'RJ27', 'Rajasthan'],
  ['JAIPUR NORTH', 'RJ45', 'Rajasthan'],

  // Sikkim (SK)
  ['GANGTOK', 'SK01', 'Sikkim'],

  // Tamil Nadu (TN)
  ['CHENNAI CENTRAL', 'TN01', 'Tamil Nadu'],
  ['CHENNAI NORTH WEST', 'TN02', 'Tamil Nadu'],
  ['CHENNAI NORTH EAST', 'TN03', 'Tamil Nadu'],
  ['CHENNAI EAST', 'TN04', 'Tamil Nadu'],
  ['CHENNAI NORTH', 'TN05', 'Tamil Nadu'],
  ['CHENNAI SOUTH EAST', 'TN06', 'Tamil Nadu'],
  ['CHENNAI SOUTH', 'TN07', 'Tamil Nadu'],
  ['CHENNAI WEST', 'TN09', 'Tamil Nadu'],
  ['CHENNAI SOUTH WEST', 'TN10', 'Tamil Nadu'],
  ['TAMBARAM', 'TN11', 'Tamil Nadu'],
  ['TIRUVALLUR', 'TN20', 'Tamil Nadu'],
  ['VELLORE', 'TN23', 'Tamil Nadu'],
  ['SALEM', 'TN30', 'Tamil Nadu'],
  ['ERODE', 'TN33', 'Tamil Nadu'],
  ['COIMBATORE SOUTH', 'TN37', 'Tamil Nadu'],
  ['COIMBATORE NORTH', 'TN38', 'Tamil Nadu'],
  ['TIRUPPUR', 'TN39', 'Tamil Nadu'],
  ['TIRUCHIRAPPALLI', 'TN45', 'Tamil Nadu'],
  ['MADURAI SOUTH', 'TN58', 'Tamil Nadu'],
  ['MADURAI NORTH', 'TN59', 'Tamil Nadu'],
  ['THANJAVUR', 'TN49', 'Tamil Nadu'],
  ['TIRUNELVELI', 'TN72', 'Tamil Nadu'],
  ['THOOTHUKUDI', 'TN69', 'Tamil Nadu'],

  // Telangana (TS)
  ['HYDERABAD CENTRAL', 'TS09', 'Telangana'],
  ['HYDERABAD NORTH', 'TS10', 'Telangana'],
  ['HYDERABAD EAST', 'TS11', 'Telangana'],
  ['HYDERABAD SOUTH', 'TS12', 'Telangana'],
  ['HYDERABAD WEST', 'TS13', 'Telangana'],
  ['RANGAREDDY', 'TS07', 'Telangana'],
  ['MEDCHAL', 'TS08', 'Telangana'],
  ['WARANGAL', 'TS03', 'Telangana'],
  ['KARIMNAGAR', 'TS02', 'Telangana'],
  ['NIZAMABAD', 'TS16', 'Telangana'],
  ['KHAMMAM', 'TS04', 'Telangana'],

  // Tripura (TR)
  ['AGARTALA', 'TR01', 'Tripura'],

  // Uttar Pradesh (UP)
  ['AGRA', 'UP80', 'Uttar Pradesh'],
  ['ALIGARH', 'UP81', 'Uttar Pradesh'],
  ['AYODHYA', 'UP42', 'Uttar Pradesh'],
  ['BAREILLY', 'UP25', 'Uttar Pradesh'],
  ['BULANDSHAHR', 'UP13', 'Uttar Pradesh'],
  ['GHAZIABAD', 'UP14', 'Uttar Pradesh'],
  ['GORAKHPUR', 'UP53', 'Uttar Pradesh'],
  ['JHANSI', 'UP93', 'Uttar Pradesh'],
  ['KANPUR NAGAR', 'UP78', 'Uttar Pradesh'],
  ['LUCKNOW', 'UP32', 'Uttar Pradesh'],
  ['MATHURA', 'UP85', 'Uttar Pradesh'],
  ['MEERUT', 'UP15', 'Uttar Pradesh'],
  ['MORADABAD', 'UP21', 'Uttar Pradesh'],
  ['MUZAFFARNAGAR', 'UP12', 'Uttar Pradesh'],
  ['NOIDA (GB NAGAR)', 'UP16', 'Uttar Pradesh'],
  ['PRAYAGRAJ', 'UP70', 'Uttar Pradesh'],
  ['SAHARANPUR', 'UP11', 'Uttar Pradesh'],
  ['VARANASI', 'UP65', 'Uttar Pradesh'],

  // Uttarakhand (UK)
  ['ALMORA', 'UK01', 'Uttarakhand'],
  ['HARIDWAR', 'UK08', 'Uttarakhand'],
  ['HALDWANI (NAINITAL)', 'UK04', 'Uttarakhand'],
  ['DEHRADUN', 'UK07', 'Uttarakhand'],
  ['ROORKEE', 'UK17', 'Uttarakhand'],
  ['RISHIKESH', 'UK14', 'Uttarakhand'],
  ['RUDRAPUR (UDHAM SINGH NAGAR)', 'UK06', 'Uttarakhand'],

  // West Bengal (WB)
  ['KOLKATA CENTRAL', 'WB01', 'West Bengal'],
  ['KOLKATA SOUTH', 'WB04', 'West Bengal'],
  ['KOLKATA NORTH', 'WB06', 'West Bengal'],
  ['HOWRAH', 'WB11', 'West Bengal'],
  ['BARASAT', 'WB25', 'West Bengal'],
  ['BARRACKPORE', 'WB23', 'West Bengal'],
  ['ASANSOL', 'WB37', 'West Bengal'],
  ['DURGAPUR', 'WB39', 'West Bengal'],
  ['SILIGURI', 'WB73', 'West Bengal'],
  ['DARJEELING', 'WB76', 'West Bengal'],
  ['KHARAGPUR', 'WB33', 'West Bengal'],
];

const EXTRA_INSURERS = [
  {
    name: 'IndusInd General Insurance Company Ltd',
    logo_url: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/d2/72/3c/d2723c8c-f858-6e28-23eb-6972b7b1f0f5/AppIcon-0-0-1x_U007emarketing-0-7-0-85-220.png/256x256bb.png',
    bg_color: '#8B1E24',
    text_color: '#FFFFFF',
  },
  {
    name: 'Zuno General Insurance',
    logo_url: 'https://www.hizuno.com/favicon.ico',
    bg_color: '#FF5A36',
    text_color: '#FFFFFF',
  },
  {
    name: 'Niva Bupa Health Insurance',
    logo_url: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/7c/08/e8/7c08e81d-9c5b-76a9-6120-26a8f14c5f3f/AppIcon-0-0-1x_U007emarketing-0-7-0-85-220.png/256x256bb.png',
    bg_color: '#0068B3',
    text_color: '#FFFFFF',
  },
  {
    name: 'Star Health & Allied Insurance',
    logo_url: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/71/92/37/719237a7-be5c-7c26-7c9f-0844bb2d8972/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/256x256bb.png',
    bg_color: '#1E3A8A',
    text_color: '#FFFFFF',
  },
  {
    name: 'ManipalCigna Health Insurance',
    logo_url: null,
    bg_color: '#005596',
    text_color: '#FFFFFF',
  },
  {
    name: 'Navi General Insurance',
    logo_url: null,
    bg_color: '#111827',
    text_color: '#FFFFFF',
  },
  {
    name: 'Raheja QBE General Insurance',
    logo_url: null,
    bg_color: '#0F4C81',
    text_color: '#FFFFFF',
  },
  {
    name: 'Kshema General Insurance',
    logo_url: null,
    bg_color: '#166534',
    text_color: '#FFFFFF',
  },
];

const STANDARD_COVERAGES = [
  'CASHLESS CLAIM SETTLEMENT',
  'AUTHORISED WORKSHOP REPAIR',
  'ZERO DEPRECIATION (BUMPER TO BUMPER)',
  'ENGINE & GEARBOX PROTECT',
  'CONSUMABLES COVER (NUTS, BOLTS, OIL)',
  'RETURN TO INVOICE (RTI)',
  'ROADSIDE ASSISTANCE (24x7 RSA)',
  'KEY & LOCK REPLACEMENT',
  'TYRE & RIM PROTECT',
  'NCB PROTECTION COVER',
  'PERSONAL ACCIDENT TO OWNER-DRIVER (15 LAKHS)',
  'THIRD PARTY PROPERTY DAMAGE (7.5 LAKHS)',
  'UNLIMITED THIRD PARTY LIABILITY',
  'WINDSHIELD GLASS COVER WITHOUT NCB LOSS',
  'EMERGENCY TOWING ASSISTANCE',
];

const ADDON_PLANS = [
  { name: 'Z', addons: ['Zero Depreciation'], rate: 0.35, description: 'Zero Depreciation only' },
  { name: 'ZC', addons: ['Zero Depreciation', 'Consumables Cover'], rate: 0.42, description: 'Zero Dep + Consumables' },
  { name: 'ZCE', addons: ['Zero Depreciation', 'Consumables Cover', 'Engine Protect'], rate: 0.52, description: 'Zero Dep + Consumables + Engine Protect' },
  { name: 'ZCET', addons: ['Zero Depreciation', 'Consumables Cover', 'Engine Protect', 'Tyre Protect'], rate: 0.62, description: 'Zero Dep + Consumables + Engine + Tyre' },
  { name: 'ZCETRTI', addons: ['Zero Depreciation', 'Consumables Cover', 'Engine Protect', 'Tyre Protect', 'Return to Invoice (RTI)'], rate: 0.78, description: 'Comprehensive + RTI' },
  { name: 'ZCE RTI', addons: ['Zero Depreciation', 'Consumables Cover', 'Engine Protect', 'Return to Invoice (RTI)'], rate: 0.70, description: 'Zero Dep + Consumables + Engine + RTI' },
  { name: 'ZCE ES', addons: ['Zero Depreciation', 'Consumables Cover', 'Engine Protect', 'Roadside Assistance (RSA)'], rate: 0.56, description: 'Zero Dep + Consumables + Engine + RSA' },
  { name: 'Z 2W', addons: ['Zero Depreciation', 'Roadside Assistance (RSA)'], rate: 0.30, description: 'Two-wheeler Zero Dep bundle' },
];

async function run() {
  console.log('1. Seeding All-India RTO Cities...');
  const cityRows = ALL_INDIA_RTOS.map(([name, rto_code, state]) => ({
    name,
    rto_code,
    state,
    is_active: true,
  }));
  for (let i = 0; i < cityRows.length; i += 100) {
    const chunk = cityRows.slice(i, i + 100);
    const { error } = await db.from('master_cities').upsert(chunk, { onConflict: 'name,rto_code' });
    if (error) console.error('City error:', error.message);
  }
  console.log(`   Seeded ${cityRows.length} All-India RTO cities.`);

  console.log('2. Seeding Comprehensive Vehicle Catalog (Manufacturers + Models)...');
  const catalogFilePath = path.resolve(__dirname, '..', 'lib', 'vehicle-catalog.ts');
  const code = fs.readFileSync(catalogFilePath, 'utf8');
  const regex = /\{ category: "([^"]+)", make: "([^"]+)", model: "([^"]+)"(?:, bodyType: "([^"]+)")?(?:, isPopular: (true|false))? \}/g;
  let match;
  const catalogRows = [];
  const mfgMap = new Map();

  while ((match = regex.exec(code)) !== null) {
    const category = match[1];
    const make = match[2];
    const model = match[3];
    const body_type = match[4] || null;
    const is_popular = match[5] === 'true';

    catalogRows.push({
      category,
      make,
      model,
      variant: '',
      body_type,
      is_popular,
      display_order: is_popular ? 10 : 100,
      is_active: true,
    });

    const mfgKey = `${category}::${make}`;
    if (!mfgMap.has(mfgKey)) {
      mfgMap.set(mfgKey, { name: make, category, is_popular, is_active: true });
    }
  }

  const mfgRows = Array.from(mfgMap.values());
  for (let i = 0; i < mfgRows.length; i += 100) {
    const { error } = await db
      .from('master_manufacturers')
      .upsert(mfgRows.slice(i, i + 100), { onConflict: 'category,name' });
    if (error) console.error('Manufacturer error:', error.message);
  }

  for (let i = 0; i < catalogRows.length; i += 100) {
    const { error } = await db
      .from('vehicle_catalog')
      .upsert(catalogRows.slice(i, i + 100), { onConflict: 'category,make,model,variant' });
    if (error) console.error('Catalog error:', error.message);
  }
  console.log(`   Seeded ${mfgRows.length} manufacturers and ${catalogRows.length} models.`);

  console.log('3. Backfilling Insurer Logos & Adding Missing Companies...');
  const { data: existingInsurers } = await db.from('insurers').select('id, name, logo_url');
  const logoByKeyword = new Map();
  for (const ins of existingInsurers || []) {
    if (ins.logo_url) {
      const firstWord = ins.name.split(/\s+/)[0].toLowerCase();
      if (!logoByKeyword.has(firstWord)) logoByKeyword.set(firstWord, ins.logo_url);
    }
  }

  for (const ins of existingInsurers || []) {
    if (!ins.logo_url) {
      const firstWord = ins.name.split(/\s+/)[0].toLowerCase();
      const matchedLogo = logoByKeyword.get(firstWord);
      if (matchedLogo) {
        await db.from('insurers').update({ logo_url: matchedLogo }).eq('id', ins.id);
      }
    }
  }

  for (const extra of EXTRA_INSURERS) {
    const exists = (existingInsurers || []).some(
      (e) => e.name.toLowerCase() === extra.name.toLowerCase(),
    );
    if (!exists) {
      await db.from('insurers').insert(extra);
    }
  }
  console.log('   Insurers synced & missing logos backfilled.');

  console.log('4. Seeding AddOn Plans & Policy Coverages...');
  for (const plan of ADDON_PLANS) {
    await db.from('master_addon_plans').upsert({ ...plan, is_active: true }, { onConflict: 'name' });
  }

  const covRows = STANDARD_COVERAGES.map((name, idx) => ({
    master_type: 'policy_coverage',
    name,
    code: `COV_${idx + 1}`,
    sort_order: (idx + 1) * 10,
    is_active: true,
  }));
  await db.from('master_lookups').upsert(covRows, { onConflict: 'master_type,name' });

  console.log('Done! All Master tables populated.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
