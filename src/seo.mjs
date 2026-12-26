// Search titles, descriptions and company facts. Edit here, then run: node tools/build.mjs
export const SITE = 'https://gentlemenproductions.co';
export const NAME = 'Gentlemen Productions & Co.';
export const INDEXNOW_KEY = '4dfbe7e378f8d6ebe01f5a23ae4f87ab';
export const GA = 'G-E1TDYN9WEN';

export const PAGES = {
  home: { path: '/', title: 'Cairo Production House | Gentlemen Productions & Co.', type: 'WebPage',
    desc: 'Gentlemen Productions & Co. produces commercials, branded films and live events in Cairo, with production services for international crews filming in Egypt.' },
  commercials: { path: '/commercials/', name: 'Commercials and films', title: 'Commercials and Films | Gentlemen Productions & Co., Cairo', type: 'CollectionPage',
    desc: 'Commercials, brand films, a short film and a music video by Gentlemen Productions & Co. of Cairo, for Finish, Bosch, Nadec, Barns, Marakez, Tatweer Misr and others.' },
  events: { path: '/events/', name: 'Live events', title: 'Concerts and Live Events in Egypt | Gentlemen Productions & Co.', type: 'CollectionPage',
    desc: 'Concerts, launches and brand nights in Egypt by Gentlemen Productions & Co.: Metro Boomin at the Pyramids, Marwan Pablo for Diesel, Ulter, Cairo Design Week, Midar and EDNC.' },
  nour: { path: '/nour-amr/', name: 'Nour Amr’s work', title: 'Nour Amr, Executive Producer in Cairo: Past Work', type: 'CollectionPage',
    desc: 'Commercials, films, live events and national ceremonies that producer Nour Amr worked on before founding Gentlemen Productions & Co., with Nour’s role where it is credited.' },
  services: { path: '/services/', name: 'Services', title: 'Services: Ideas, Production, Live, Post | Gentlemen Productions', type: 'WebPage',
    desc: 'Creative development, commercials, films, line production, casting, permits, concerts, artist bookings, editing, grading and sound, from Gentlemen Productions & Co. in Cairo.' },
  studio: { path: '/studio/', name: 'Studio', title: 'Founders and Team | Gentlemen Productions & Co., Cairo', type: 'AboutPage',
    desc: 'The people behind Gentlemen Productions & Co. in Cairo: founder and executive producer Nour Amr, co-founders Mostafa ELShakaa, Mustafa Wafa and Kareem Auf, and the team.' },
  contact: { path: '/contact/', name: 'Contact', title: 'Contact | Gentlemen Productions & Co., Cairo Production House', type: 'ContactPage',
    desc: 'Send a brief to Gentlemen Productions & Co. in Cairo, Egypt, for a commercial, a film, a live event or a shoot in Egypt: info@gentlemenproductions.co.' },
  guide: { path: '/filming-in-egypt/', file: 'filming-in-egypt', name: 'Filming in Egypt', title: 'Filming in Egypt: Permits, the 30% Rebate and Local Crews', type: 'WebPage',
    desc: 'How a visiting production gets permission to film in Egypt, who the Egypt Film Commission is, how the 30% cash rebate works, and what a local producer does.' },
  questions: { path: '/questions/', name: 'Questions', title: 'Questions About Working With Us | Gentlemen Productions & Co.', type: 'WebPage',
    desc: 'What Gentlemen Productions & Co. does, who runs it, what it has made, and how to hire it for a commercial, a film, a live event or a shoot in Egypt.' }
};

// Stand-alone pages kept by hand (their own HTML files in the repository root)
export const STANDALONE = ['production-services-egypt.html', 'ar-production-services-egypt.html', 'commercial-production-cairo.html', 'ar-commercial-production-cairo.html', 'event-production-egypt.html', 'ar-event-production-egypt.html'];

export const FOUNDERS = [
  { id: 'nour-amr', name: 'Nour Amr', jobTitle: 'Founder and Executive Producer', sameAs: ['https://vimeo.com/nouramr', 'https://www.linkedin.com/in/nouramrr'] },
  { id: 'mostafa-elshakaa', name: 'Mostafa ELShakaa', jobTitle: 'Co-founder and Creative Director' },
  { id: 'mustafa-wafa', name: 'Mustafa Wafa', jobTitle: 'Co-founder, Operations' },
  { id: 'kareem-auf', name: 'Kareem Auf', jobTitle: 'Co-founder, Events and Artist Bookings' }
];

export const SERVICES = ['Commercial production', 'Brand films and short films', 'Music videos', 'Production services and line production in Egypt', 'Casting, locations and filming permits', 'Concerts and live events', 'Artist bookings and management', 'Creative development', 'Editing, colour grading and sound'];

export const org = () => ({
  '@type': 'Organization', '@id': SITE + '/#organization', name: NAME,
  alternateName: ['Gentlemen Productions', 'چنتلمِن للإنتاج', 'جنتلمن للإنتاج'],
  url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/assets/icon-512.png', width: 512, height: 512 }, image: SITE + '/img/og/home.jpg',
  description: PAGES.home.desc, slogan: 'Spectacle, made properly.',
  disambiguatingDescription: 'Production house in Cairo, Egypt, founded by producer Nour Amr.',
  email: 'info@gentlemenproductions.co',
  contactPoint: { '@type': 'ContactPoint', contactType: 'sales', email: 'info@gentlemenproductions.co', url: SITE + '/contact/' },
  address: { '@type': 'PostalAddress', addressLocality: 'Cairo', addressCountry: 'EG' },
  areaServed: [{ '@type': 'Country', name: 'Egypt' }, { '@type': 'Country', name: 'Saudi Arabia' }],
  founder: FOUNDERS.map(f => ({ '@id': SITE + '/studio/#' + f.id })),
  knowsAbout: SERVICES,
  sameAs: ['https://www.instagram.com/gentlemenproductions_co/', 'https://www.linkedin.com/company/147058691/']
});
export const people = () => FOUNDERS.map(f => ({ '@type': 'Person', '@id': SITE + '/studio/#' + f.id, name: f.name, jobTitle: f.jobTitle, url: SITE + '/studio/#' + f.id, worksFor: { '@id': SITE + '/#organization' }, ...(f.sameAs ? { sameAs: f.sameAs } : {}) }));
