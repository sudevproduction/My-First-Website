import type {
  AssetRecord,
  DamehdiImportSummary,
  OhtRecord,
  PumpRecord,
  SiteEmployee,
  SitePayrollSummary,
  SystemAuditEntry,
} from '../types';

export const DAMEHDI_SITE_ID = 'SITE-01';
export const DAMEHDI_DEFAULT_PASSWORD = 'CMR@XYZ';
export const DAMEHDI_IMPORT_VERSION = 2;

export interface DamehdiRawEmployeeRow {
  rowNo: number;
  name: string;
  username: string;
  designation: string;
  mobile: string;
  dateOfJoining: string;
  workLocation: string;
  zone: string;
  ohtOrSump: string;
  salaryMonthly: number | null;
  paymentMode: 'Bank' | 'Cash';
}

const DAMEHDI_RAW_EMPLOYEES: DamehdiRawEmployeeRow[] = [
  { rowNo: 1, name: 'Amit Kumar Singh', username: 'AMIT123', designation: 'Plant Manager', mobile: '9429057033', dateOfJoining: '15-07-2024', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 64000, paymentMode: 'Bank' },
  { rowNo: 2, name: 'Punit Kumar Tiwari', username: 'PUNI123', designation: 'Supervisor', mobile: '7999772591', dateOfJoining: '01-02-2018', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 25000, paymentMode: 'Bank' },
  { rowNo: 3, name: 'Ram Nath', username: 'RAMN123', designation: 'Supervisor OHT', mobile: '9893657276', dateOfJoining: '10-02-2026', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 14000, paymentMode: 'Bank' },
  { rowNo: 4, name: 'Mitrabhan', username: 'MITR123', designation: 'Lab Tech Asst.', mobile: '7999615831', dateOfJoining: '12-04-2023', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 10500, paymentMode: 'Cash' },
  { rowNo: 5, name: 'Rajendra Kumar', username: 'RAJE123', designation: 'Lab Tech. (Jr.)', mobile: '7828149354', dateOfJoining: '21-08-2024', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 9000, paymentMode: 'Cash' },
  { rowNo: 6, name: 'Tirath', username: 'TIRA123', designation: 'Lab Tech Asst. (MMSKY)', mobile: '6264092417', dateOfJoining: '', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 2500, paymentMode: 'Cash' },
  { rowNo: 7, name: 'Raghuwer Nanda', username: 'RAGH123', designation: 'Electrician', mobile: '9372807370', dateOfJoining: '04-12-2025', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 10000, paymentMode: 'Cash' },
  { rowNo: 8, name: 'Jitender Pandey', username: 'JITE123', designation: 'Fitter Asst. cum Op.', mobile: '930183501', dateOfJoining: '16-10-2019', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 15000, paymentMode: 'Cash' },
  { rowNo: 9, name: 'Virender Singh', username: 'VIRE123', designation: 'Driver JCB', mobile: '8305826332', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 13800, paymentMode: 'Cash' },
  { rowNo: 10, name: 'Prakash', username: 'PRAK123', designation: 'Cleaner', mobile: '', dateOfJoining: '01-04-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 7000, paymentMode: 'Cash' },
  { rowNo: 11, name: 'Faganu Lal Manjhi', username: 'FAGA123', designation: 'Cleaner', mobile: '', dateOfJoining: '01-05-2023', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 6100, paymentMode: 'Cash' },
  { rowNo: 12, name: 'Kandhai Singh', username: 'KAND123', designation: 'Watchman', mobile: '9516251226', dateOfJoining: '01-01-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 6600, paymentMode: 'Cash' },
  { rowNo: 13, name: 'Vatan Singh', username: 'VATA123', designation: 'Cook', mobile: '7879576680', dateOfJoining: '23-10-2026', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 7800, paymentMode: 'Cash' },
  { rowNo: 14, name: 'Daal Chand', username: 'DAAL123', designation: 'Pump Op. Intake', mobile: '7240853728', dateOfJoining: '01-02-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: 'Intake Well', salaryMonthly: 8500, paymentMode: 'Cash' },
  { rowNo: 15, name: 'Nayan Bhan Singh', username: 'NAYA123', designation: 'Pump Op. Intake', mobile: '9244697003', dateOfJoining: '01-08-2023', workLocation: 'Damehdi', zone: '', ohtOrSump: 'Intake Well', salaryMonthly: 7500, paymentMode: 'Cash' },
  { rowNo: 16, name: 'Sanjay Singh', username: 'SANJ123', designation: 'Pump Op. Intake', mobile: '7828959175', dateOfJoining: '01-10-2024', workLocation: 'Damehdi', zone: '', ohtOrSump: 'Intake Well', salaryMonthly: 7000, paymentMode: 'Cash' },
  { rowNo: 17, name: 'Mool Chand', username: 'MOOL123', designation: 'Pump Op. WTP', mobile: '9826169152', dateOfJoining: '11-12-2020', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 10900, paymentMode: 'Cash' },
  { rowNo: 18, name: 'Gulab Singh', username: 'GULA123', designation: 'Pump Op. WTP', mobile: '7049409366', dateOfJoining: '01-04-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 8700, paymentMode: 'Cash' },
  { rowNo: 19, name: 'Heera Maravi', username: 'HEER123', designation: 'Pump Op. WTP', mobile: '9753310586', dateOfJoining: '01-04-2021', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 8700, paymentMode: 'Cash' },
  { rowNo: 20, name: 'Sadanand', username: 'SADA123', designation: 'Pump Op. WTP', mobile: '8719068307', dateOfJoining: '15-09-2022', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 7500, paymentMode: 'Cash' },
  { rowNo: 21, name: 'Gulson', username: 'GULS123', designation: 'Pump Op. WTP (MMSKY)', mobile: '9238761085', dateOfJoining: '', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 2500, paymentMode: 'Cash' },
  { rowNo: 22, name: 'Ganesh', username: 'GANE123', designation: 'Pump Op. WTP (MMSKY)', mobile: '7999577995', dateOfJoining: '', workLocation: 'Damehdi', zone: '', ohtOrSump: 'WTP', salaryMonthly: 2500, paymentMode: 'Cash' },
  { rowNo: 23, name: 'Jiyalal', username: 'JIYA123', designation: 'Fitter Asst. Pipe Line', mobile: '6266697384', dateOfJoining: '12-10-2019', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 8400, paymentMode: 'Cash' },
  { rowNo: 24, name: 'Om Prakash', username: 'OMPR123', designation: 'Fitter/DR (Jr.) Pipe Line', mobile: '6266697384', dateOfJoining: '03-02-2020', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 11600, paymentMode: 'Cash' },
  { rowNo: 25, name: 'Mukesh Dhurve (Bada)', username: 'MUKE123', designation: 'Helper Pipe Line', mobile: '6267599249', dateOfJoining: '04-03-2022', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 8400, paymentMode: 'Cash' },
  { rowNo: 26, name: 'Mukesh Maravi', username: 'MUKE123B', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '02-10-2022', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 8150, paymentMode: 'Cash' },
  { rowNo: 27, name: 'Gopal', username: 'GOPA123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '04-03-2022', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 8150, paymentMode: 'Cash' },
  { rowNo: 28, name: 'Bodhan', username: 'BODH123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '09-01-2023', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 8150, paymentMode: 'Cash' },
  { rowNo: 29, name: 'Pralhad', username: 'PRAL123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '12-07-2024', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: 7550, paymentMode: 'Cash' },
  { rowNo: 30, name: 'Ram Kumar', username: 'RAMK123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '', workLocation: 'Damehdi', zone: '', ohtOrSump: '', salaryMonthly: null, paymentMode: 'Cash' },
  { rowNo: 31, name: 'Roshan Mishra', username: 'ROSH123', designation: 'Supervisor IPS / OHT', mobile: '7987039763', dateOfJoining: '08-12-2020', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 19500, paymentMode: 'Bank' },
  { rowNo: 32, name: 'Raj Dixit', username: 'RAJD123', designation: 'Supervisor OHT', mobile: '8817433706', dateOfJoining: '11-01-2021', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 11100, paymentMode: 'Bank' },
  { rowNo: 33, name: 'Ganesh', username: 'GANE123B', designation: 'Electrician (Jr.)', mobile: '9407062564', dateOfJoining: '06-01-2025', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 14800, paymentMode: 'Bank' },
  { rowNo: 34, name: 'Indrapal Patale', username: 'INDR123', designation: 'Pump Op. IPS (Shift A)', mobile: '9301165883', dateOfJoining: '05-02-2021', workLocation: 'Benibari', zone: '', ohtOrSump: 'IPS', salaryMonthly: 8800, paymentMode: 'Cash' },
  { rowNo: 35, name: 'Gourav Pathak', username: 'GOUR123', designation: 'Pump Op. IPS (Shift B)', mobile: '6263010961', dateOfJoining: '01-10-2026', workLocation: 'Benibari', zone: '', ohtOrSump: 'IPS', salaryMonthly: 14500, paymentMode: 'Bank' },
  { rowNo: 36, name: 'Durga Pr Pathak', username: 'DURG123', designation: 'Pump Op. IPS (Shift C)', mobile: '6263010961', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: '', ohtOrSump: 'IPS', salaryMonthly: 9300, paymentMode: 'Cash' },
  { rowNo: 37, name: 'Sushil', username: 'SUSH123', designation: 'Fitter/DR (Jr.) Pipe Line', mobile: '8120649876', dateOfJoining: '06-10-2019', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 12250, paymentMode: 'Bank' },
  { rowNo: 38, name: 'Charkhu', username: 'CHAR123', designation: 'Fitter Asst. Pipe Line', mobile: '7067429305', dateOfJoining: '10-02-2020', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 11600, paymentMode: 'Cash' },
  { rowNo: 39, name: 'Subhash Yadav', username: 'SUBH123', designation: 'Helper Pipe Line', mobile: '8319978717', dateOfJoining: '01-02-2020', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 9650, paymentMode: 'Cash' },
  { rowNo: 40, name: 'Shivkumar', username: 'SHIV123', designation: 'Helper Pipe Line', mobile: '7067418598', dateOfJoining: '01-02-2021', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 8400, paymentMode: 'Cash' },
  { rowNo: 41, name: 'Chain Singh', username: 'CHAI123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 8372, paymentMode: 'Cash' },
  { rowNo: 42, name: 'Sher Singh', username: 'SHER123', designation: 'Helper Pipe Line', mobile: '9713226095', dateOfJoining: '05-04-2021', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 8150, paymentMode: 'Cash' },
  { rowNo: 43, name: 'Suresh', username: 'SURE123', designation: 'Helper Pipe Line', mobile: '', dateOfJoining: '', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 7332, paymentMode: 'Cash' },
  { rowNo: 44, name: 'Krishna Kumar', username: 'KRIS123', designation: 'Helper Pipe Line', mobile: '6261309293', dateOfJoining: '01-11-2026', workLocation: 'Benibari', zone: '', ohtOrSump: '', salaryMonthly: 7000, paymentMode: 'Cash' },
  { rowNo: 45, name: 'Gopal Singh', username: 'GOPA123B', designation: 'Valve Operator', mobile: '8780379052', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Ghuidadar MBR', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 46, name: 'Mahendra Singh', username: 'MAHE123', designation: 'Valve Operator', mobile: '6268778246', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Sarwahi', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 47, name: 'Sukhpal Singh', username: 'SUKH123', designation: 'Valve Operator', mobile: '7247284146', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Purga', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 48, name: 'Ram Kripal Singh', username: 'RAMK123B', designation: 'Valve Operator', mobile: '6267742946', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Damehdi', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 49, name: 'Vatan Singh', username: 'VATA123B', designation: 'Valve Operator', mobile: '7879576680', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Koylari', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 50, name: 'Hemant Singh', username: 'HEMA123', designation: 'Valve Operator', mobile: '7722910074', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Salaiya', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 51, name: 'Ram Prasad Singh', username: 'RAMP123', designation: 'Valve Operator', mobile: '6266783201', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Sanchara', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 52, name: 'Bajranj Singh', username: 'BAJR123', designation: 'Valve Operator', mobile: '8450069886', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Sanchara Sump', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 53, name: 'Sunil Singh', username: 'SUNI123', designation: 'Valve Operator', mobile: '9244236360', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Deori', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 54, name: 'Ravi Praskah Marko', username: 'RAVI123', designation: 'Valve Operator', mobile: '8319484604', dateOfJoining: '01-08-2023', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Thadpather', salaryMonthly: 3550, paymentMode: 'Cash' },
  { rowNo: 55, name: 'Balram Singh Marko', username: 'BALR123', designation: 'Valve Operator', mobile: '', dateOfJoining: '01-08-2023', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Thadpather', salaryMonthly: 3550, paymentMode: 'Cash' },
  { rowNo: 56, name: 'Ramprasad Singh', username: 'RAMP123B', designation: 'Valve Operator', mobile: '6260236765', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Khetgaon', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 57, name: 'Jaydev Singh', username: 'JAYD123', designation: 'Valve Operator', mobile: '8815760259', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Rausarkhar', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 58, name: 'Mahesh Singh', username: 'MAHE123B', designation: 'Valve Operator', mobile: '8667847508', dateOfJoining: '14-01-2021', workLocation: 'Damehdi', zone: 'MBR - Gravity', ohtOrSump: 'Keshwani', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 59, name: 'Bhupendra Singh Dhurvey', username: 'BHUP123', designation: 'Valve Operator', mobile: '7489619167', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Kachratola', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 60, name: 'Israkh Khan', username: 'ISRA123', designation: 'Valve Operator', mobile: '9244979087', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Farahda', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 61, name: 'Narendra Singh', username: 'NARE123', designation: 'Valve Operator', mobile: '7620498753', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Bijapuri', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 62, name: 'Virendra Singh', username: 'VIRE123B', designation: 'Valve Operator', mobile: '9770682519', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Branjh', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 63, name: 'Dayaram', username: 'DAYA123', designation: 'Valve Operator', mobile: '6262347613', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Ghogri', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 64, name: 'Santosh Singh', username: 'SANT123', designation: 'Valve Operator', mobile: '930346268', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Itour', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 65, name: 'Bajrang', username: 'BAJR123B', designation: 'Valve Operator', mobile: '8450069886', dateOfJoining: '15-01-2021', workLocation: 'Damehdi', zone: 'IPS-Gravity', ohtOrSump: 'Bijora Sump', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 66, name: 'Pankaj Yadav', username: 'PANK123', designation: 'Valve Operator', mobile: '8103481273', dateOfJoining: '01-10-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Benibari', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 67, name: 'Mohit Kumar Vishwakarma', username: 'MOHI123', designation: 'Valve Operator', mobile: '6268502038', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Andhiyarkhoh', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 68, name: 'Dileep Kumar Mahobiya', username: 'DILE123', designation: 'Valve Operator', mobile: '9302536729', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Pouni', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 69, name: 'Chain Singh', username: 'CHAI123B', designation: 'Valve Operator', mobile: '6268392980', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Manpur', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 70, name: 'Dhansay Singh', username: 'DHAN123', designation: 'Valve Operator', mobile: '9691303984', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Kohka', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 71, name: 'Dhieer Singh', username: 'DHIE123', designation: 'Valve Operator', mobile: '7974589859', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Baidra', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 72, name: 'Patiram Singh', username: 'PATI123', designation: 'Valve Operator', mobile: '9098539369', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Antariya', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 73, name: 'Dhananjay Kumar', username: 'DHAN123B', designation: 'Valve Operator', mobile: '7725845471', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Pipriya', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 74, name: 'Bhola Prasad', username: 'BHOL123', designation: 'Valve Operator', mobile: '9131142159', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Dubsara', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 75, name: 'Kamlesh', username: 'KAML123', designation: 'Valve Operator', mobile: '7489521911', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2A', ohtOrSump: 'Lalpur', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 76, name: 'Nem Singh', username: 'NEMS123', designation: 'Valve Operator', mobile: '6260332878', dateOfJoining: '01-06-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Saraitola', salaryMonthly: 6000, paymentMode: 'Cash' },
  { rowNo: 77, name: 'Saligram', username: 'SALI123', designation: 'Valve Operator', mobile: '8319777281', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Tulra', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 78, name: 'Jageshwar', username: 'JAGE123', designation: 'Valve Operator', mobile: '9617324641', dateOfJoining: '01-07-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Shyamduwari', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 79, name: 'Komal Lal', username: 'KOMA123', designation: 'Valve Operator', mobile: '9399210625', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Karan Pathar', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 80, name: 'Pati Ram', username: 'PATI123B', designation: 'Valve Operator', mobile: '9303722270', dateOfJoining: '20-06-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Charkumar', salaryMonthly: 4000, paymentMode: 'Cash' },
  { rowNo: 81, name: 'Harilal', username: 'HARI123', designation: 'Valve Operator', mobile: '7999601454', dateOfJoining: '14-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Manjhauli', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 82, name: 'Ajmer Singh', username: 'AJME123', designation: 'Valve Operator', mobile: '9329049475', dateOfJoining: '14-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Nagmala', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 83, name: 'Santosh Lal', username: 'SANT123B', designation: 'Valve Operator', mobile: '9407416117', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Dhawai', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 84, name: 'Raghuraj Singh', username: 'RAGH123B', designation: 'Valve Operator', mobile: '8817528331', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Jarha', salaryMonthly: 5500, paymentMode: 'Cash' },
  { rowNo: 85, name: 'Mahesh Singh', username: 'MAHE123C', designation: 'Valve Operator', mobile: '8305751966', dateOfJoining: '15-01-2021', workLocation: 'Benibari', zone: 'IPS-2B', ohtOrSump: 'Suadand', salaryMonthly: 5500, paymentMode: 'Cash' },
];

const DUPLICATE_MOBILES = new Set(['8450069886', '6266697384', '6263010961']);

function mapDesignationToCategory(designation: string): SiteEmployee['category'] {
  if (designation === 'Plant Manager') return 'Plant Incharge';
  if (designation.startsWith('Supervisor')) return 'Supervisor';
  if (designation.startsWith('Pump Op.')) return 'Pump Operator';
  if (designation === 'Valve Operator') return 'Valve Operator';
  return 'Other Staff';
}

export function buildDamehdiEmployees(): SiteEmployee[] {
  return DAMEHDI_RAW_EMPLOYEES.map((row) => {
    const isPi = row.rowNo === 1;
    const category = mapDesignationToCategory(row.designation);
    const flags: string[] = ['Default password – change required'];
    if (row.salaryMonthly === null) {
      flags.push('Salary pending');
    }
    if (row.mobile && DUPLICATE_MOBILES.has(row.mobile)) {
      flags.push('Duplicate mobile – verify');
    }
    if (row.username === 'OMPR123') {
      flags.push('Needs verification');
    }

    return {
      id: isPi ? 'PI-01' : row.username,
      username: row.username,
      siteId: DAMEHDI_SITE_ID,
      name: row.name,
      category,
      designation: row.designation,
      mobile: row.mobile,
      dateOfJoining: row.dateOfJoining,
      workLocation: row.workLocation,
      zone: row.zone || undefined,
      assignedAssetId: row.ohtOrSump || undefined,
      salaryMonthly: row.salaryMonthly,
      paymentMode: row.paymentMode,
      bankAccountDetails: '',
      flags,
      mustChangePassword: true,
      dutyNote:
        row.paymentMode === 'Bank'
          ? 'Bank transfer (Account/IFSC not provided)'
          : undefined,
      status: 'Active',
      createdAt: '2026-12-10',
    };
  });
}

const OHT_ZONES_SPEC: { zone: string; ohts: { name: string; ops: { code: string; name: string }[] }[] }[] = [
  {
    zone: 'MBR - Gravity',
    ohts: [
      { name: 'Sarwahi', ops: [{ code: 'MAHE123', name: 'Mahendra Singh' }] },
      { name: 'Purga', ops: [{ code: 'SUKH123', name: 'Sukhpal Singh' }] },
      { name: 'Damehdi', ops: [{ code: 'RAMK123B', name: 'Ram Kripal Singh' }] },
      { name: 'Koylari', ops: [{ code: 'VATA123B', name: 'Vatan Singh' }] },
      { name: 'Salaiya', ops: [{ code: 'HEMA123', name: 'Hemant Singh' }] },
      { name: 'Sanchara', ops: [{ code: 'RAMP123', name: 'Ram Prasad Singh' }] },
      { name: 'Deori', ops: [{ code: 'SUNI123', name: 'Sunil Singh' }] },
      {
        name: 'Thadpather',
        ops: [
          { code: 'RAVI123', name: 'Ravi Praskah Marko' },
          { code: 'BALR123', name: 'Balram Singh Marko' },
        ],
      },
      { name: 'Khetgaon', ops: [{ code: 'RAMP123B', name: 'Ramprasad Singh' }] },
      { name: 'Rausarkhar', ops: [{ code: 'JAYD123', name: 'Jaydev Singh' }] },
      { name: 'Keshwani', ops: [{ code: 'MAHE123B', name: 'Mahesh Singh' }] },
    ],
  },
  {
    zone: 'IPS-Gravity',
    ohts: [
      { name: 'Kachratola', ops: [{ code: 'BHUP123', name: 'Bhupendra Singh Dhurvey' }] },
      { name: 'Farahda', ops: [{ code: 'ISRA123', name: 'Israkh Khan' }] },
      { name: 'Bijapuri', ops: [{ code: 'NARE123', name: 'Narendra Singh' }] },
      { name: 'Branjh', ops: [{ code: 'VIRE123B', name: 'Virendra Singh' }] },
      { name: 'Ghogri', ops: [{ code: 'DAYA123', name: 'Dayaram' }] },
      { name: 'Itour', ops: [{ code: 'SANT123', name: 'Santosh Singh' }] },
    ],
  },
  {
    zone: 'IPS-2A',
    ohts: [
      { name: 'Benibari', ops: [{ code: 'PANK123', name: 'Pankaj Yadav' }] },
      { name: 'Andhiyarkhoh', ops: [{ code: 'MOHI123', name: 'Mohit Kumar Vishwakarma' }] },
      { name: 'Pouni', ops: [{ code: 'DILE123', name: 'Dileep Kumar Mahobiya' }] },
      { name: 'Manpur', ops: [{ code: 'CHAI123B', name: 'Chain Singh' }] },
      { name: 'Kohka', ops: [{ code: 'DHAN123', name: 'Dhansay Singh' }] },
      { name: 'Baidra', ops: [{ code: 'DHIE123', name: 'Dhieer Singh' }] },
      { name: 'Antariya', ops: [{ code: 'PATI123', name: 'Patiram Singh' }] },
      { name: 'Pipriya', ops: [{ code: 'DHAN123B', name: 'Dhananjay Kumar' }] },
      { name: 'Dubsara', ops: [{ code: 'BHOL123', name: 'Bhola Prasad' }] },
      { name: 'Lalpur', ops: [{ code: 'KAML123', name: 'Kamlesh' }] },
    ],
  },
  {
    zone: 'IPS-2B',
    ohts: [
      { name: 'Saraitola', ops: [{ code: 'NEMS123', name: 'Nem Singh' }] },
      { name: 'Tulra', ops: [{ code: 'SALI123', name: 'Saligram' }] },
      { name: 'Shyamduwari', ops: [{ code: 'JAGE123', name: 'Jageshwar' }] },
      { name: 'Karan Pathar', ops: [{ code: 'KOMA123', name: 'Komal Lal' }] },
      { name: 'Charkumar', ops: [{ code: 'PATI123B', name: 'Pati Ram' }] },
      { name: 'Manjhauli', ops: [{ code: 'HARI123', name: 'Harilal' }] },
      { name: 'Nagmala', ops: [{ code: 'AJME123', name: 'Ajmer Singh' }] },
      { name: 'Dhawai', ops: [{ code: 'SANT123B', name: 'Santosh Lal' }] },
      { name: 'Jarha', ops: [{ code: 'RAGH123B', name: 'Raghuraj Singh' }] },
      { name: 'Suadand', ops: [{ code: 'MAHE123C', name: 'Mahesh Singh' }] },
    ],
  },
];

export function buildDamehdiAssets(): AssetRecord[] {
  const createdAt = '2026-12-10';
  const assets: AssetRecord[] = [
    {
      id: 'AST-DHA-INT-01',
      name: 'Intake Well',
      siteId: DAMEHDI_SITE_ID,
      category: 'Intake',
      location: 'Narmada River',
      capacity: '10.5 MLD',
      pumpSummary: '2 Working + 1 Standby (3 pumps)',
      status: 'Active',
      assignedOperatorCode: 'DAAL123',
      assignedOperatorName: 'Daal Chand, Nayan Bhan Singh, Sanjay Singh',
      assignedOperatorCodes: ['DAAL123', 'NAYA123', 'SANJ123'],
      assignedOperatorNames: ['Daal Chand', 'Nayan Bhan Singh', 'Sanjay Singh'],
      meterId: 'EM-DHA-INT',
      createdAt,
      archived: false,
    },
    {
      id: 'AST-DHA-WTP-01',
      name: 'WTP',
      siteId: DAMEHDI_SITE_ID,
      category: 'WTP',
      location: 'Damehdi Village',
      capacity: '10.5 MLD',
      pumpSummary: '2 Working + 2 Standby (4 pumps)',
      status: 'Active',
      assignedOperatorCode: 'MOOL123',
      assignedOperatorName: 'Mool Chand, Gulab Singh, Heera Maravi, Sadanand, Gulson, Ganesh',
      assignedOperatorCodes: ['MOOL123', 'GULA123', 'HEER123', 'SADA123', 'GULS123', 'GANE123'],
      assignedOperatorNames: ['Mool Chand', 'Gulab Singh', 'Heera Maravi', 'Sadanand', 'Gulson', 'Ganesh'],
      meterId: 'EM-DHA-WTP',
      createdAt,
      archived: false,
    },
    {
      id: 'AST-DHA-MBR-01',
      name: 'Ghuidadar MBR',
      siteId: DAMEHDI_SITE_ID,
      category: 'OHMBR',
      location: 'Ghuidadar Village',
      zone: 'MBR - Gravity',
      status: 'Active',
      assignedOperatorCode: 'GOPA123B',
      assignedOperatorName: 'Gopal Singh',
      assignedOperatorCodes: ['GOPA123B'],
      assignedOperatorNames: ['Gopal Singh'],
      meterId: 'BFM-DHA-MBR',
      createdAt,
      archived: false,
    },
    {
      id: 'AST-DHA-SUMP-01',
      name: 'Bijora Sump',
      siteId: DAMEHDI_SITE_ID,
      category: 'SUMP',
      location: 'Bijora Village',
      zone: 'IPS-Gravity',
      pumpSummary: 'SUMP-1 · 1 Working + 1 Standby (2 pumps)',
      status: 'Active',
      assignedOperatorCode: 'BAJR123B',
      assignedOperatorName: 'Bajrang',
      assignedOperatorCodes: ['BAJR123B'],
      assignedOperatorNames: ['Bajrang'],
      meterId: 'BFM-DHA-SMP1',
      createdAt,
      archived: false,
    },
    {
      id: 'AST-DHA-SUMP-02',
      name: 'Sanchara Sump',
      siteId: DAMEHDI_SITE_ID,
      category: 'SUMP',
      location: 'Sanchara Village',
      zone: 'MBR - Gravity',
      pumpSummary: 'SUMP-2 · 1 Working + 1 Standby (2 pumps)',
      status: 'Active',
      assignedOperatorCode: 'BAJR123',
      assignedOperatorName: 'Bajranj Singh',
      assignedOperatorCodes: ['BAJR123'],
      assignedOperatorNames: ['Bajranj Singh'],
      meterId: 'BFM-DHA-SMP2',
      createdAt,
      archived: false,
    },
    {
      id: 'AST-DHA-IPS-01',
      name: 'IPS (Benibari)',
      siteId: DAMEHDI_SITE_ID,
      category: 'IPS',
      location: 'Benibari Village',
      operatingZones: ['IPS-2A', 'IPS-2B'],
      pumpSummary: '2 Working + 2 Standby (4 pumps)',
      status: 'Active',
      assignedOperatorCode: 'INDR123',
      assignedOperatorName: 'Indrapal Patale, Gourav Pathak, Durga Pr Pathak',
      assignedOperatorCodes: ['INDR123', 'GOUR123', 'DURG123'],
      assignedOperatorNames: ['Indrapal Patale', 'Gourav Pathak', 'Durga Pr Pathak'],
      meterId: 'EM-DHA-IPS',
      createdAt,
      archived: false,
    },
  ];

  let ohtSeq = 1;
  for (const group of OHT_ZONES_SPEC) {
    for (const oht of group.ohts) {
      const numStr = String(ohtSeq).padStart(2, '0');
      const opCodes = oht.ops.map((o) => o.code);
      const opNames = oht.ops.map((o) => o.name);
      assets.push({
        id: `AST-DHA-OHT-${numStr}`,
        name: oht.name,
        siteId: DAMEHDI_SITE_ID,
        category: 'OHT',
        location: group.zone,
        zone: group.zone,
        status: 'Active',
        assignedOperatorCode: opCodes.join(', '),
        assignedOperatorName: opNames.join(' / '),
        assignedOperatorCodes: opCodes,
        assignedOperatorNames: opNames,
        meterId: `BFM-DHA-${numStr}`,
        createdAt,
        archived: false,
      });
      ohtSeq += 1;
    }
  }

  return assets;
}

export function buildDamehdiPumps(): PumpRecord[] {
  const zeroHistory = [
    { date: '03 Dec', run: 0, idle: 24 },
    { date: '04 Dec', run: 0, idle: 24 },
    { date: '05 Dec', run: 0, idle: 24 },
    { date: '06 Dec', run: 0, idle: 24 },
    { date: '07 Dec', run: 0, idle: 24 },
    { date: '08 Dec', run: 0, idle: 24 },
    { date: '09 Dec', run: 0, idle: 24 },
  ];

  const defs: {
    id: string;
    station: string;
    parentUnit: string;
    zone?: string;
    pumpName: string;
    dutyStatus: 'Working' | 'Standby';
    spec: string;
    meterId: string;
    ops: { code: string; name: string }[];
  }[] = [
    // Intake Well (Narmada River) — 2 Working + 1 Standby (3 pumps)
    {
      id: 'PMP-DHA-INT-01',
      station: 'Intake Well',
      parentUnit: 'Intake Well · Narmada River',
      pumpName: 'Intake Pump-01',
      dutyStatus: 'Working',
      spec: 'Raw Water Intake Pump (10.5 MLD Unit)',
      meterId: 'EM-DHA-INT-01',
      ops: [{ code: 'DAAL123', name: 'Daal Chand' }],
    },
    {
      id: 'PMP-DHA-INT-02',
      station: 'Intake Well',
      parentUnit: 'Intake Well · Narmada River',
      pumpName: 'Intake Pump-02',
      dutyStatus: 'Working',
      spec: 'Raw Water Intake Pump (10.5 MLD Unit)',
      meterId: 'EM-DHA-INT-02',
      ops: [{ code: 'NAYA123', name: 'Nayan Bhan Singh' }],
    },
    {
      id: 'PMP-DHA-INT-03',
      station: 'Intake Well',
      parentUnit: 'Intake Well · Narmada River',
      pumpName: 'Intake Pump-03 (Standby)',
      dutyStatus: 'Standby',
      spec: 'Raw Water Intake Standby Pump',
      meterId: 'EM-DHA-INT-03',
      ops: [{ code: 'SANJ123', name: 'Sanjay Singh' }],
    },
    // WTP (Damehdi Village) — 2 Working + 2 Standby (4 pumps)
    {
      id: 'PMP-DHA-WTP-01',
      station: 'WTP',
      parentUnit: 'WTP · Damehdi Village',
      pumpName: 'WTP Clear Water Pump-01',
      dutyStatus: 'Working',
      spec: 'Clear Water Pumping Unit',
      meterId: 'EM-DHA-WTP-01',
      ops: [
        { code: 'MOOL123', name: 'Mool Chand' },
        { code: 'GULS123', name: 'Gulson' },
      ],
    },
    {
      id: 'PMP-DHA-WTP-02',
      station: 'WTP',
      parentUnit: 'WTP · Damehdi Village',
      pumpName: 'WTP Clear Water Pump-02',
      dutyStatus: 'Working',
      spec: 'Clear Water Pumping Unit',
      meterId: 'EM-DHA-WTP-02',
      ops: [
        { code: 'GULA123', name: 'Gulab Singh' },
        { code: 'GANE123', name: 'Ganesh' },
      ],
    },
    {
      id: 'PMP-DHA-WTP-03',
      station: 'WTP',
      parentUnit: 'WTP · Damehdi Village',
      pumpName: 'WTP Clear Water Pump-03 (Standby)',
      dutyStatus: 'Standby',
      spec: 'Clear Water Standby Unit',
      meterId: 'EM-DHA-WTP-03',
      ops: [{ code: 'HEER123', name: 'Heera Maravi' }],
    },
    {
      id: 'PMP-DHA-WTP-04',
      station: 'WTP',
      parentUnit: 'WTP · Damehdi Village',
      pumpName: 'WTP Clear Water Pump-04 (Standby)',
      dutyStatus: 'Standby',
      spec: 'Clear Water Standby Unit',
      meterId: 'EM-DHA-WTP-04',
      ops: [{ code: 'SADA123', name: 'Sadanand' }],
    },
    // SUMP-1 Bijora Sump (Bijora Village) — 1 Working + 1 Standby (2 pumps)
    {
      id: 'PMP-DHA-S1-01',
      station: 'Bijora Sump (SUMP-1)',
      parentUnit: 'Bijora Sump (SUMP-1) · Bijora Village',
      zone: 'IPS-Gravity',
      pumpName: 'Bijora Sump Pump-01',
      dutyStatus: 'Working',
      spec: 'Sump Booster Pump',
      meterId: 'EM-DHA-S1-01',
      ops: [{ code: 'BAJR123B', name: 'Bajrang' }],
    },
    {
      id: 'PMP-DHA-S1-02',
      station: 'Bijora Sump (SUMP-1)',
      parentUnit: 'Bijora Sump (SUMP-1) · Bijora Village',
      zone: 'IPS-Gravity',
      pumpName: 'Bijora Sump Pump-02 (Standby)',
      dutyStatus: 'Standby',
      spec: 'Sump Standby Pump',
      meterId: 'EM-DHA-S1-02',
      ops: [{ code: 'BAJR123B', name: 'Bajrang' }],
    },
    // SUMP-2 Sanchara Sump (Sanchara Village) — 1 Working + 1 Standby (2 pumps)
    {
      id: 'PMP-DHA-S2-01',
      station: 'Sanchara Sump (SUMP-2)',
      parentUnit: 'Sanchara Sump (SUMP-2) · Sanchara Village',
      zone: 'MBR - Gravity',
      pumpName: 'Sanchara Sump Pump-01',
      dutyStatus: 'Working',
      spec: 'Sump Booster Pump',
      meterId: 'EM-DHA-S2-01',
      ops: [{ code: 'BAJR123', name: 'Bajranj Singh' }],
    },
    {
      id: 'PMP-DHA-S2-02',
      station: 'Sanchara Sump (SUMP-2)',
      parentUnit: 'Sanchara Sump (SUMP-2) · Sanchara Village',
      zone: 'MBR - Gravity',
      pumpName: 'Sanchara Sump Pump-02 (Standby)',
      dutyStatus: 'Standby',
      spec: 'Sump Standby Pump',
      meterId: 'EM-DHA-S2-02',
      ops: [{ code: 'BAJR123', name: 'Bajranj Singh' }],
    },
    // IPS (Benibari Village, Zones IPS-2A & IPS-2B) — 2 Working + 2 Standby (4 pumps)
    {
      id: 'PMP-DHA-IPS-01',
      station: 'IPS (Benibari)',
      parentUnit: 'IPS · Benibari Village',
      zone: 'IPS-2A',
      pumpName: 'IPS Pump-01 (Zone IPS-2A)',
      dutyStatus: 'Working',
      spec: 'IPS Pumping Unit (Shift A)',
      meterId: 'EM-DHA-IPS-01',
      ops: [{ code: 'INDR123', name: 'Indrapal Patale' }],
    },
    {
      id: 'PMP-DHA-IPS-02',
      station: 'IPS (Benibari)',
      parentUnit: 'IPS · Benibari Village',
      zone: 'IPS-2B',
      pumpName: 'IPS Pump-02 (Zone IPS-2B)',
      dutyStatus: 'Working',
      spec: 'IPS Pumping Unit (Shift B)',
      meterId: 'EM-DHA-IPS-02',
      ops: [{ code: 'GOUR123', name: 'Gourav Pathak' }],
    },
    {
      id: 'PMP-DHA-IPS-03',
      station: 'IPS (Benibari)',
      parentUnit: 'IPS · Benibari Village',
      zone: 'IPS-2A',
      pumpName: 'IPS Pump-03 (Standby · IPS-2A)',
      dutyStatus: 'Standby',
      spec: 'IPS Standby Unit (Shift C)',
      meterId: 'EM-DHA-IPS-03',
      ops: [{ code: 'DURG123', name: 'Durga Pr Pathak' }],
    },
    {
      id: 'PMP-DHA-IPS-04',
      station: 'IPS (Benibari)',
      parentUnit: 'IPS · Benibari Village',
      zone: 'IPS-2B',
      pumpName: 'IPS Pump-04 (Standby · IPS-2B)',
      dutyStatus: 'Standby',
      spec: 'IPS Standby Unit (Rotation)',
      meterId: 'EM-DHA-IPS-04',
      ops: [
        { code: 'INDR123', name: 'Indrapal Patale' },
        { code: 'GOUR123', name: 'Gourav Pathak' },
        { code: 'DURG123', name: 'Durga Pr Pathak' },
      ],
    },
  ];

  return defs.map((d) => ({
    id: d.id,
    siteId: DAMEHDI_SITE_ID,
    station: d.station,
    parentUnit: d.parentUnit,
    zone: d.zone,
    dutyStatus: d.dutyStatus,
    pumpName: d.pumpName,
    spec: d.spec,
    meterId: d.meterId,
    operatorCode: d.ops.map((o) => o.code).join(', '),
    operatorName: d.ops.map((o) => o.name).join(' / '),
    operatorCodes: d.ops.map((o) => o.code),
    operatorNames: d.ops.map((o) => o.name),
    status: d.dutyStatus,
    runningHoursToday: 0,
    idleHoursToday: 0,
    energyMeterKwh: 0,
    energyUsedToday: 0,
    breakdowns30d: 0,
    photoStatus: 'PHOTO NOT SUBMITTED',
    weeklyHours: structuredClone(zeroHistory),
  }));
}

export function buildDamehdiOhts(): OhtRecord[] {
  const list: OhtRecord[] = [];
  let seq = 1;

  for (const group of OHT_ZONES_SPEC) {
    for (const oht of group.ohts) {
      const numStr = String(seq).padStart(2, '0');
      list.push({
        id: oht.name,
        siteId: DAMEHDI_SITE_ID,
        zone: group.zone,
        operatorCode: oht.ops.map((o) => o.code).join(', '),
        operatorName: oht.ops.map((o) => o.name).join(' / '),
        operatorCodes: oht.ops.map((o) => o.code),
        operatorNames: oht.ops.map((o) => o.name),
        meterId: `BFM-DHA-${numStr}`,
        minMaxFlow: '110 – 220 kL/day',
        currentReading: null,
        prevReading: 0,
        lastSubmitted: 'Not yet submitted',
        photoStatus: 'PHOTO NOT SUBMITTED',
        history: [],
      });
      seq += 1;
    }
  }

  // Also include Ghuidadar MBR, Bijora Sump, Sanchara Sump tracker entries for assigned VO logs
  list.push(
    {
      id: 'Ghuidadar MBR',
      siteId: DAMEHDI_SITE_ID,
      zone: 'MBR - Gravity',
      operatorCode: 'GOPA123B',
      operatorName: 'Gopal Singh',
      operatorCodes: ['GOPA123B'],
      operatorNames: ['Gopal Singh'],
      meterId: 'BFM-DHA-MBR',
      minMaxFlow: 'MBR Reservoir',
      currentReading: null,
      prevReading: 0,
      lastSubmitted: 'Not yet submitted',
      photoStatus: 'PHOTO NOT SUBMITTED',
      history: [],
    },
    {
      id: 'Bijora Sump',
      siteId: DAMEHDI_SITE_ID,
      zone: 'IPS-Gravity',
      operatorCode: 'BAJR123B',
      operatorName: 'Bajrang',
      operatorCodes: ['BAJR123B'],
      operatorNames: ['Bajrang'],
      meterId: 'BFM-DHA-SMP1',
      minMaxFlow: 'SUMP-1',
      currentReading: null,
      prevReading: 0,
      lastSubmitted: 'Not yet submitted',
      photoStatus: 'PHOTO NOT SUBMITTED',
      history: [],
    },
    {
      id: 'Sanchara Sump',
      siteId: DAMEHDI_SITE_ID,
      zone: 'MBR - Gravity',
      operatorCode: 'BAJR123',
      operatorName: 'Bajranj Singh',
      operatorCodes: ['BAJR123'],
      operatorNames: ['Bajranj Singh'],
      meterId: 'BFM-DHA-SMP2',
      minMaxFlow: 'SUMP-2',
      currentReading: null,
      prevReading: 0,
      lastSubmitted: 'Not yet submitted',
      photoStatus: 'PHOTO NOT SUBMITTED',
      history: [],
    }
  );

  return list;
}

export function buildDamehdiPayrollSummary(): SitePayrollSummary {
  const emps = buildDamehdiEmployees();
  const totalKnownCtc = emps.reduce((sum, e) => sum + (e.salaryMonthly ?? 0), 0);
  return {
    siteId: DAMEHDI_SITE_ID,
    siteName: 'Damehdi',
    totalStaff: emps.length,
    presentToday: 0,
    attendancePct: 0,
    netPayable: totalKnownCtc,
    status: 'Pending Approval',
    paymentRef: 'Salary pending (1 staff)',
    piSalaryPaid: false,
    piSalaryMonth: 'Dec 2026',
    piSalaryRef: '—',
  };
}

export const DAMEHDI_IMPORT_SUMMARY: DamehdiImportSummary = {
  siteId: DAMEHDI_SITE_ID,
  siteName: 'Damehdi',
  importedAt: '2026-12-10',
  sourceRows: 85,
  uniqueEmployees: 85,
  mergedAccounts: [],
  categoryCounts: {
    plantIncharge: 1,
    supervisor: 4,
    pumpOperator: 12,
    valveOperator: 41,
    otherStaff: 27,
  },
  infrastructureCounts: {
    intakeWells: 1,
    wtps: 1,
    mbrs: 1,
    sumps: 2,
    ipsStations: 1,
    ohts: 37,
    pumps: 15,
  },
  flaggedCounts: {
    defaultPasswordRequired: 85,
    missingMobile: 10,
    duplicateMobile: 6,
    salaryPending: 1,
    needsVerification: 1,
  },
  duplicateUsernamesResolved: [
    'MUKE123B',
    'GANE123B',
    'GOPA123B',
    'RAMK123B',
    'VATA123B',
    'RAMP123B',
    'MAHE123B',
    'VIRE123B',
    'BAJR123B',
    'CHAI123B',
    'DHAN123B',
    'PATI123B',
    'SANT123B',
    'RAGH123B',
    'MAHE123C',
  ],
};

export const DAMEHDI_IMPORT_AUDIT_ENTRY: SystemAuditEntry = {
  id: 'SYS-IMP-DAMEHDI-01',
  category: 'Site Data Import',
  actorId: 'SYSTEM',
  actorName: 'Damehdi Site Data Import',
  actorRole: 'Enterprise Data Migration',
  targetId: DAMEHDI_SITE_ID,
  targetName: 'Damehdi (10.5 MLD)',
  siteId: DAMEHDI_SITE_ID,
  action: 'Damehdi Infrastructure & 85-Staff Register Imported',
  oldValue: 'Placeholder Damehdi assets (OHT-01..OHT-30) & placeholder staff',
  newValue:
    '1 Intake Well (3 pumps) + 1 WTP (4 pumps) + Ghuidadar MBR + 2 Sumps (4 pumps) + IPS Benibari (4 pumps) + 37 OHTs + 85 staff (PI: AMIT123)',
  timestamp: '10 Dec 2026, 11:30 PM',
};
