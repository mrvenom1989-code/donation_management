export interface InstitutionDetails {
  name: string;
  shortName: string;
  address: string;
  email: string;
  registrationNumber: string;
}

export function getInstitutionDetails(): InstitutionDetails {
  return {
    name:
      process.env.NEXT_PUBLIC_INSTITUTION_NAME ||
      "SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA",
    shortName: process.env.NEXT_PUBLIC_INSTITUTION_SHORT_NAME || "SHSSA",
    address:
      process.env.NEXT_PUBLIC_INSTITUTION_ADDRESS ||
      "1500 Sixmileway South, Lethbridge, Alberta T1K 8G2",
    email:
      process.env.NEXT_PUBLIC_INSTITUTION_CONTACT_EMAIL ||
      "sanatanlethbridge@gmail.com",
    registrationNumber:
      process.env.NEXT_PUBLIC_INSTITUTION_REGISTRATION_NUMBER ||
      "516171758 RR0001",
  };
}
