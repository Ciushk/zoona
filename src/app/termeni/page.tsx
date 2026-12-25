import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageLayout } from '@/components/LegalPageLayout';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Termeni și condiții de utilizare',
  description: `Termenii și condițiile de utilizare ale platformei ${LEGAL_CONFIG.brandName} (${LEGAL_CONFIG.domain}), operată de ${LEGAL_CONFIG.companyName}: publicare gratuită, rol de intermediar tehnic, promovări Stripe, DSA și ANPC.`,
  alternates: { canonical: '/termeni' },
};

const SECTIONS = [
  { id: 'operator', title: '1. Identificarea operatorului' },
  { id: 'rol-platforma', title: '2. Rolul platformei Zoona' },
  { id: 'cont', title: '3. Contul de utilizator' },
  { id: 'anunturi', title: '4. Publicarea anunțurilor' },
  { id: 'evaluari', title: '5. Sistemul de evaluări reciproce' },
  { id: 'promovari', title: '6. Servicii plătite de promovare' },
  { id: 'moderare-dsa', title: '7. Moderare, ștergere și DSA' },
  { id: 'raspundere-litigii', title: '8. Răspundere, lege aplicabilă și SAL' },
];

export default function TermeniPage() {
  return (
    <LegalPageLayout
      title="Termeni și condiții de utilizare"
      currentPath="/termeni"
      subtitle={`Condițiile care guvernează accesul și utilizarea platformei de anunțuri locale ${LEGAL_CONFIG.brandName} (${LEGAL_CONFIG.domain}), redactate în conformitate cu legislația română și europeană aplicabilă.`}
      sections={SECTIONS}
    >
      <section id="operator">
        <h2>1. Identificarea operatorului (Legea nr. 365/2002)</h2>
        <p>
          Platforma online <strong>{LEGAL_CONFIG.brandName}</strong> (accesibilă la adresa{' '}
          <strong>https://zoona.ro</strong>, ca aplicație web progresivă — PWA și prin aplicația
          mobilă Android <strong>Zoona</strong>) este operată de{' '}
          <strong>{LEGAL_CONFIG.companyName}</strong>, persoană juridică română cu sediul social în{' '}
          {LEGAL_CONFIG.address}, înregistrată la Registrul Comerțului sub nr. ORC{' '}
          <strong>{LEGAL_CONFIG.regCom}</strong>, cod unic de înregistrare{' '}
          <strong>{LEGAL_CONFIG.cui}</strong> ({LEGAL_CONFIG.vatStatus}), reprezentată legal de
          administrator <strong>{LEGAL_CONFIG.administrator}</strong>.
        </p>
        <p>
          Date de contact oficiale: telefon{' '}
          <a
            href={LEGAL_CONFIG.phoneHref}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.phone}
          </a>
          , email{' '}
          <a
            href={`mailto:${LEGAL_CONFIG.contactEmail}`}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.contactEmail}
          </a>
          , website operator{' '}
          <a
            href={LEGAL_CONFIG.companyWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.companyWebsite}
          </a>
          . Pentru sesizări privind conținutul ilegal conform Regulamentului (UE) 2022/2065 (DSA),
          punctul unic de contact este{' '}
          <a
            href={`mailto:${LEGAL_CONFIG.dsaEmail}`}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.dsaEmail}
          </a>{' '}
          sau formularul dedicat din pagina{' '}
          <Link href="/raporteaza" className="font-semibold text-[var(--primary)] hover:underline">
            Raportează conținut
          </Link>
          .
        </p>
      </section>

      <section id="rol-platforma">
        <h2>2. Rolul platformei Zoona</h2>
        <p>
          <strong>Zoona este exclusiv un furnizor de servicii de găzduire și intermediere tehnică</strong>{' '}
          care pune la dispoziția utilizatorilor un spațiu digital pentru publicarea și descoperirea
          anunțurilor locale din România.
        </p>
        <ul>
          <li>
            <strong>Contract direct între utilizatori:</strong> Orice înțelegere de vânzare,
            cumpărare, închiriere, prestare de servicii sau adopție se încheie exclusiv și direct
            între utilizatorul care a publicat anunțul și persoana interesată.
          </li>
          <li>
            <strong>Fără implicare în tranzacție:</strong> Zoona NU este parte în tranzacție, NU
            devine proprietar al bunurilor listate și NU oferă garanții privind existența, calitatea,
            siguranța sau legalitatea acestora.
          </li>
          <li>
            <strong>Fără curier integrat și fără escrow:</strong> Zoona NU oferă servicii de livrare
            prin curier integrat, NU oferă serviciu de „verificare colet” și NU procesează plăți
            între cumpărător și vânzător. Predarea se face prin întâlnire directă sau prin
            modalități stabilite strict între părți.
          </li>
        </ul>
      </section>

      <section id="cont">
        <h2>3. Contul de utilizator</h2>
        <ul>
          <li>
            <strong>Vârsta minimă:</strong> Crearea unui cont și publicarea de anunțuri sunt permise
            exclusiv persoanelor fizice care au împlinit <strong>18 ani</strong> sau persoanelor
            juridice reprezentate legal.
          </li>
          <li>
            <strong>Veridicitatea datelor:</strong> Utilizatorul are obligația de a furniza date
            reale și actualizate (nume afișat, email, număr de telefon dacă alege să îl afișeze) și
            să nu pretindă identitatea altei persoane sau firme.
          </li>
          <li>
            <strong>Securitatea contului:</strong> Ești responsabil pentru păstrarea confidențialității
            datelor de autentificare și pentru toată activitatea desfășurată din contul tău.
          </li>
          <li>
            <strong>Suspendare sau închidere:</strong> Ne rezervăm dreptul de a restricționa,
            suspenda sau șterge conturile implicate în fraude, phishing, spam, hărțuire sau
            încălcarea repetată a{' '}
            <Link href="/reguli" className="font-semibold text-[var(--primary)] hover:underline">
              Regulilor de publicare
            </Link>
            .
          </li>
        </ul>
      </section>

      <section id="anunturi">
        <h2>4. Publicarea anunțurilor</h2>
        <ul>
          <li>
            <strong>Publicare 100% gratuită:</strong> Postarea anunțurilor standard pe Zoona este
            gratuită pentru toate categoriile disponibile, fără taxe ascunse sau comisioane la
            vânzare.
          </li>
          <li>
            <strong>Responsabilitatea conținutului:</strong> Vânzătorul răspunde integral pentru
            exactitatea titlului, descrierii, specificațiilor, prețului, locației și pentru dreptul
            de a utiliza fotografiile încărcate.
          </li>
          <li>
            <strong>Valabilitate și actualizare:</strong> Anunțurile trebuie să reflecte bunuri sau
            servicii disponibile real. După încheierea tranzacției, vânzătorul trebuie să marcheze
            anunțul ca vândut sau să îl dezactiveze.
          </li>
        </ul>
      </section>

      <section id="evaluari">
        <h2>5. Sistemul de evaluări reciproce (/10)</h2>
        <p>
          Pentru creșterea încrederii în comunitate, Zoona pune la dispoziție un sistem de evaluări
          reciproce pe scară de la 2,5 la 10,0:
        </p>
        <ul>
          <li>
            Evaluările se deblochează exclusiv după ce vânzătorul marchează anunțul ca „Vândut” și
            selectează cumpărătorul din conversațiile reale de pe platformă.
          </li>
          <li>
            Publicarea este simultană (double-blind) sau la expirarea ferestrei de 21 de zile,
            pentru a preveni recenziile de răzbunare.
          </li>
          <li>
            Sunt strict interzise recenziile false, șantajul prin rating, limbajul injurios sau
            publicarea de date cu caracter personal în comentarii. Ne rezervăm dreptul de a elimina
            recenziile raportate care încalcă aceste reguli.
          </li>
        </ul>
      </section>

      <section id="promovari">
        <h2>6. Servicii plătite de promovare (Stripe, Google Play &amp; OUG 34/2014)</h2>
        <p>
          Utilizatorii pot opta, în mod complet voluntar, pentru pachete de promovare a anunțurilor
          (ex. poziționare evidențiată sau reactualizări automate):
        </p>
        <ul>
          <li>
            <strong>Prețuri finale, plată și facturare (6.3):</strong> Toate tarifele afișate în
            RON în interfața platformei utilizate (web sau aplicația mobilă) sunt{' '}
            <strong>prețuri finale</strong> înainte de confirmarea plății.{' '}
            <strong>{LEGAL_CONFIG.companyName}</strong> este{' '}
            <strong>{LEGAL_CONFIG.vatStatus}</strong>, astfel încât nu se adaugă TVA. Plățile sunt
            procesate securizat prin furnizorul integrat în platforma utilizată:{' '}
            <strong>{LEGAL_CONFIG.paymentProcessor}</strong> pe website (<code>zoona.ro</code>),
            respectiv <strong>Google Play Billing</strong> (Google Ireland Limited / Google
            Commerce Limited) în aplicația mobilă Android. Zoona nu colectează și nu stochează
            numere de card sau coduri CVV. Nu există abonamente recurente automate (plățile sunt
            unice per pachet ales). Pentru achizițiile efectuate pe web se emite factură fiscală
            transmisă în <strong>RO e-Factura</strong> (OUG nr. 120/2021). Pentru achizițiile
            efectuate prin <strong>Google Play Billing</strong>, confirmarea plății / chitanța
            fiscală este emisă conform mecanismului Google Play.
          </li>
          <li>
            <strong>
              Dreptul de retragere și activare imediată (6.4 — OUG nr. 34/2014 art. 14 alin. 3 și
              art. 16 lit. a):
            </strong>{' '}
            Pentru serviciul de <em>Reactualizare instant</em> (prestat integral imediat), solicitarea
            începerii imediate duce la pierderea dreptului de retragere de 14 zile odată ce
            reactualizarea a fost executată complet (art. 16 lit. a). Pentru pachetele cu durată
            determinată (3, 7 sau 30 de zile), în cazul retragerii înainte de expirarea pachetului
            după începerea prestării la cererea expresă a consumatorului, se aplică plata
            proporțională pentru zilele deja prestate (art. 14 alin. 3), iar după prestarea
            completă a pachetului dreptul de retragere se pierde (art. 16 lit. a). Pentru pachetele
            de promovare achiziționate în aplicația Android prin{' '}
            <strong>Google Play Billing</strong>, solicitările de retragere sau rambursare (în
            condițiile OUG nr. 34/2014 de mai sus și ale politicilor Google Play) pot fi inițiate
            prin contul Google Play sau prin email la{' '}
            <a
              href={`mailto:${LEGAL_CONFIG.contactEmail}`}
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              {LEGAL_CONFIG.contactEmail}
            </a>
            , menționând numărul comenzii Google Play (<code>GPA.xxxx</code>).
          </li>
          <li>
            Dacă un anunț promovat este șters ulterior pentru încălcarea{' '}
            <Link href="/reguli" className="font-semibold text-[var(--primary)] hover:underline">
              Regulilor de publicare
            </Link>{' '}
            sau pentru conținut ilegal, suma aferentă promovării nu se rambursează.
          </li>
        </ul>
      </section>

      <section id="moderare-dsa">
        <h2>7. Moderare, raportare și dreptul la contestație (DSA)</h2>
        <p>
          În conformitate cu Regulamentul (UE) 2022/2065 privind serviciile digitale (Digital
          Services Act — DSA):
        </p>
        <ul>
          <li>
            Orice persoană poate semnala conținut ilegal sau contrar regulilor prin formularul{' '}
            <Link href="/raporteaza" className="font-semibold text-[var(--primary)] hover:underline">
              Raportează conținut (DSA)
            </Link>
            , primind confirmare automată cu număr de referință <code>DSA-...</code>.
          </li>
          <li>
            La eliminarea unui anunț, restricționarea vizibilității sau suspendarea unui cont,
            utilizatorul primește o motivare clară privind temeiul deciziei (încălcarea legii sau a
            termenilor Zoona).
          </li>
          <li>
            Utilizatorii pot contesta orice decizie de moderare în termen de 6 luni prin pagina{' '}
            <Link href="/contact" className="font-semibold text-[var(--primary)] hover:underline">
              Contact
            </Link>{' '}
            sau la{' '}
            <a
              href={`mailto:${LEGAL_CONFIG.dsaEmail}`}
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              {LEGAL_CONFIG.dsaEmail}
            </a>
            .
          </li>
        </ul>
      </section>

      <section id="raspundere-litigii">
        <h2>8. Limitarea răspunderii, lege aplicabilă și ANPC / SAL</h2>
        <p>
          Zoona depune eforturi rezonabile pentru disponibilitatea continuă a platformei, însă nu
          garantează funcționarea neîntreruptă sau lipsită de erori tehnice și nu răspunde pentru
          pierderi indirecte rezultate din tranzacțiile dintre utilizatori.
        </p>
        <p>
          Toate elementele de brand, design, cod sursă și logo-urile Zoona aparțin{' '}
          <strong>{LEGAL_CONFIG.companyName}</strong>. Acești termeni sunt guvernați de legea
          română. Eventualele litigii cu consumatorii se pot soluționa amiabil, prin{' '}
          <a
            href={LEGAL_CONFIG.anpcSalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            ANPC — Soluționarea Alternativă a Litigiilor (SAL)
          </a>{' '}
          sau de către instanțele competente din România.
        </p>
      </section>
    </LegalPageLayout>
  );
}
