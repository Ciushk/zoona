import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageLayout } from '@/components/LegalPageLayout';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Politica de confidențialitate (GDPR)',
  description: `Cum colectează, utilizează și protejează ${LEGAL_CONFIG.companyName} datele cu caracter personal pe ${LEGAL_CONFIG.brandName} (${LEGAL_CONFIG.domain}), conform Regulamentului (UE) 2016/679 (GDPR).`,
  alternates: { canonical: '/confidentialitate' },
};

const SECTIONS = [
  { id: 'operator-gdpr', title: '1. Operatorul de date' },
  { id: 'date-colectate', title: '2. Ce date colectăm și temeiul legal' },
  { id: 'cv', title: '3. CV-uri și aplicări la joburi (Zoona Joburi)' },
  { id: 'imputerniciti', title: '4. Împuterniciți, sub-procesatori și SEE' },
  { id: 'stocare', title: '5. Durata de stocare' },
  { id: 'drepturi', title: '6. Drepturile tale (GDPR)' },
  { id: 'plangeri', title: '7. Autoritatea de supraveghere' },
];

export default function ConfidentialitatePage() {
  return (
    <LegalPageLayout
      title="Politica de confidențialitate (GDPR)"
      currentPath="/confidentialitate"
      subtitle={`Transparență deplină asupra datelor personale prelucrate pe ${LEGAL_CONFIG.brandName} (${LEGAL_CONFIG.domain}), în conformitate cu Regulamentul (UE) 2016/679 (GDPR) și legislația națională.`}
      sections={SECTIONS}
    >
      <section id="operator-gdpr">
        <h2>1. Operatorul de date cu caracter personal</h2>
        <p>
          Operatorul datelor cu caracter personal colectate prin intermediul platformei{' '}
          <strong>{LEGAL_CONFIG.domain}</strong> este{' '}
          <strong>{LEGAL_CONFIG.companyName}</strong>, CUI <strong>{LEGAL_CONFIG.cui}</strong>,
          Nr. ORC <strong>{LEGAL_CONFIG.regCom}</strong> ({LEGAL_CONFIG.vatStatus}), cu sediul social
          în {LEGAL_CONFIG.address}, reprezentată de administrator{' '}
          <strong>{LEGAL_CONFIG.administrator}</strong>.
        </p>
        <p>
          Pentru orice solicitare privind protecția datelor personale, ne poți contacta la{' '}
          <a
            href={`mailto:${LEGAL_CONFIG.contactEmail}`}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.contactEmail}
          </a>{' '}
          sau telefonic la{' '}
          <a
            href={LEGAL_CONFIG.phoneHref}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.phone}
          </a>{' '}
          ({LEGAL_CONFIG.companyWebsite}).
        </p>
      </section>

      <section id="date-colectate">
        <h2>2. Ce date colectăm, scopul și temeiul legal (art. 6 GDPR)</h2>
        <ul>
          <li>
            <strong>Cont și autentificare:</strong> nume afișat, adresă de email, fotografie de
            profil (dacă te conectezi prin Google / Facebook) și opțional număr de telefon. Temei:
            executarea contractului (art. 6 alin. 1 lit. b GDPR).
          </li>
          <li>
            <strong>Anunțuri publicate și locație:</strong> titlu, descriere, fotografii, județ,
            oraș/sector și, opțional, adresă stradală. Implicit, pe hartă și în pagina publică a
            anunțului afișăm doar o <strong>zonă aproximativă (~700 m)</strong> fără strada exactă,
            cu excepția cazului în care alegi explicit afișarea adresei exacte. Temei: executarea
            contractului (art. 6 alin. 1 lit. b).
          </li>
          <li>
            <strong>Locația GPS și notificările Push ale dispozitivului:</strong> locația este
            accesată exclusiv cu permisiunea expresă acordată în browser sau în aplicația mobilă
            Android, pentru a identifica orașul apropiat și a filtra anunțurile pe rază.
            Coordonatele nu sunt vândute și nu sunt folosite pentru urmărire publicitară. Pentru
            notificările push utilizăm Web Push (browser/PWA) și aplicația mobilă Android (token
            Firebase Cloud Messaging — FCM). Temei: consimțământ (art. 6 alin. 1 lit. a).
          </li>
          <li>
            <strong>Mesaje chat, filtru anti-phishing și evaluări:</strong> mesajele trimise între
            utilizatori prin chat-ul intern sunt verificate automat de un filtru anti-spam /
            anti-phishing (pentru blocarea linkurilor false de curierat/plată, a tentativelor de
            fraudă și a limbajului vulgar), iar evaluările <code>/10</code> sunt asociate
            tranzacțiilor finalizate. Temei: executarea contractului și interes legitim pentru
            prevenirea fraudelor (art. 6 alin. 1 lit. b și f).
          </li>
          <li>
            <strong>Plăți pentru promovări opționale:</strong> plățile sunt procesate exclusiv de{' '}
            <strong>{LEGAL_CONFIG.paymentProcessor}</strong>; Zoona{' '}
            <strong>nu stochează numere de card</strong> sau coduri CVV, ci doar identificatorul
            tranzacției, pachetul achiziționat și datele de facturare (RO e-Factura). Temei:
            executarea contractului și obligație legală fiscală (art. 6 alin. 1 lit. b și c).
          </li>
          <li>
            <strong>Securitate și protecție anti-bot:</strong> verificări Google reCAPTCHA la
            înregistrare și jurnalizarea raportărilor DSA. Temei: interes legitim și obligație legală
            (art. 6 alin. 1 lit. c și f).
          </li>
          <li>
            <strong>Analitică și marketing (doar cu acord):</strong> Date de navigare, evenimente (ex. vizualizare pagină, creare cont, publicare anunț, contactare vânzător), identificatori cookie/pixel (Google Analytics 4, Google Ads, Meta Pixel, TikTok Pixel), date tehnice ale dispozitivului și browserului (ex. adresa IP, user agent) transmise furnizorului la încărcarea pixelului. Măsurarea performanței site-ului, statistici agregate și măsurarea conversiilor campaniilor publicitare. Temei: consimțământ expres prin bannerul de cookies (art. 6 alin. 1 lit. a) — dezactivate implicit.
          </li>
          <li>
            <strong>Statistici anonime de campanie:</strong> Doar totaluri zilnice agregate pe sursă/campanie/pagină de aterizare; fără IP, cookie-uri, ID-uri sau valori click-id. Măsurarea eficienței campaniilor publicitare. Nu sunt date cu caracter personal (consid. 26 GDPR).
          </li>
          <li>
            <strong>Candidați: CV în profil și aplicări:</strong> Datele din CV (nume, titlu profesional, telefon, email, oraș, disponibilitate, experiență, studii, competențe, limbi, permis de conducere), CV PDF opțional, mesajul de aplicare, statusul aplicării și mesajele cu firma. Scop: Crearea CV-ului, trimiterea aplicării către firma aleasă (o copie a CV-ului din momentul aplicării), afișarea statusului și conversația în Mesaje. Temei: Demersuri făcute la cererea candidatului înainte de un eventual contract și executarea contractului cu Zoona (art. 6 alin. 1 lit. b).
          </li>
          <li>
            <strong>Candidați: CV vizibil pentru angajatori (opțional):</strong> Datele din CV, fără telefon, email și CV PDF până când candidatul răspunde unei firme. Scop: Găsirea candidatului de către firme cu CUI verificat. Temei: Consimțământ, retras oricând din /cont/cv (art. 6 alin. 1 lit. a).
          </li>
          <li>
            <strong>Angajatori:</strong> Denumire, CUI, date de contact ale firmei și ale persoanei care gestionează contul, joburile publicate. Scop: Verificarea firmei (CUI, prin datele publice ANAF), publicarea joburilor și primirea aplicărilor. Temei: Executarea contractului (art. 6 alin. 1 lit. b) și interesul legitim de a preveni joburile false (art. 6 alin. 1 lit. f).
          </li>
        </ul>
      </section>

      <section id="cv">
        <h2>3. CV-uri și aplicări la joburi (Zoona Joburi)</h2>
        <p>
          <strong>3.1. CV-ul din profil.</strong> Îți completezi CV-ul o singură dată în{' '}
          <Link href="/cont/cv" className="font-semibold text-[var(--primary)] hover:underline">
            /cont/cv
          </Link>{' '}
          și poți adăuga un CV PDF. Îl poți modifica sau șterge oricând.
        </p>
        <p>
          <strong>3.2. Când aplici prin Zoona,</strong> firma aleasă primește în Mesaje o copie a
          CV-ului tău din acel moment (inclusiv datele de contact și PDF-ul, dacă l-ai adăugat) și
          mesajul tău. Modificările ulterioare ale CV-ului nu schimbă aplicările deja trimise. Vei
          vedea când firma a deschis aplicarea și statusul pe care i-l dă.
        </p>
        <p>
          <strong>3.3. Firma care primește aplicarea</strong> devine operator separat pentru datele
          tale (art. 4 pct. 7 GDPR) și răspunde pentru felul în care le folosește în recrutare,
          inclusiv pentru copiile pe care le descarcă. Firmelor le este interzis să folosească
          criterii discriminatorii (OG nr. 137/2000), conform{' '}
          <Link href="/reguli" className="font-semibold text-[var(--primary)] hover:underline">
            Regulilor de publicare
          </Link>
          .
        </p>
        <p>
          <strong>3.4. CV vizibil pentru angajatori</strong> este opțional și dezactivat implicit.
          Dacă îl activezi, firmele cu CUI verificat îți pot găsi CV-ul și îți pot scrie. Telefonul,
          emailul și PDF-ul apar doar după ce răspunzi unei firme. Îl poți opri oricând din{' '}
          <Link href="/cont/cv" className="font-semibold text-[var(--primary)] hover:underline">
            /cont/cv
          </Link>
          .
        </p>
        <p>
          <strong>3.5. Ce să nu pui în CV:</strong> CNP, serie de buletin, date despre sănătate,
          religie, apartenență politică sau sindicală ori alte date care nu sunt necesare jobului.
        </p>
        <p>
          <strong>3.6. Aplicarea pe site-ul firmei:</strong> dacă alegi „Aplică pe site-ul firmei”,
          pleci de pe Zoona și nu trimitem niciun CV; se aplică politica firmei respective.
        </p>
      </section>

      <section id="imputerniciti">
        <h2>4. Împuterniciți, sub-procesatori și transferuri SEE</h2>
        <p>
          Nu vindem datele tale personale. Pentru funcționarea tehnică a platformei și, doar cu
          acordul tău, pentru analitică/publicitate, datele pot fi prelucrate de următorii parteneri
          de încredere:
        </p>
        <ul>
          <li>
            <strong>Firebase / Google Cloud</strong> (găzduire App Hosting, autentificare Firebase
            Auth, bază de date Cloud Firestore în regiunea <code>europe-west4</code> — Olanda și{' '}
            <strong>Firebase Cloud Messaging (FCM)</strong> pentru notificări push în aplicația
            Android);
          </li>
          <li>
            <strong>Cloudflare R2</strong> (stocare securizată pentru fotografiile anunțurilor și
            CV-urile PDF ale candidaților);
          </li>
          <li>
            <strong>Resend</strong> (trimiterea emailurilor tranzacționale: verificare cont,
            alerte preț, notificări chat, confirmări DSA);
          </li>
          <li>
            <strong>ANAF (API public)</strong> (verificarea automată a CUI-ului și a stării
            fiscale pentru conturile de firmă);
          </li>
          <li>
            <strong>Google &amp; Facebook Login (OAuth)</strong> (autentificare rapidă opțională,
            inclusiv callback-ul Meta Data Deletion pentru ștergerea datelor asociate);
          </li>
          <li>
            <strong>{LEGAL_CONFIG.paymentProcessor}</strong> (procesarea securizată a plăților pe
            website) și{' '}
            <strong>Google Ireland Limited / Google Commerce Limited (Google Play Billing)</strong>{' '}
            (procesarea și validarea achizițiilor in-app în aplicația Android);
          </li>
          <li>
            <strong>Web Push PWA (browser/dispozitiv)</strong> (livrarea notificărilor push
            activate de tine);
          </li>
          <li>
            <strong>Google Analytics 4 (GA4), Google Ads &amp; Meta Pixel</strong> (activat
            exclusiv după acordul tău explicit în bannerul de cookies);
          </li>
          <li>
            <strong>TikTok Technology Limited (Irlanda)</strong> — TikTok Pixel „Zoona.ro Web” (doar pe website, doar după acordul pentru marketing). Pentru colectarea și transmiterea datelor prin pixel, Zoona și TikTok pot acționa ca operatori asociați (art. 26 GDPR); prelucrările ulterioare făcute de TikTok sunt descrise în politica de confidențialitate TikTok.
          </li>
          <li>
            <strong>Google reCAPTCHA</strong> (protecția formularelor împotriva traficului automat
            și spam-ului).
          </li>
        </ul>
        <p>
          <strong>Transferuri în afara Spațiului Economic European (SEE):</strong> Anumiți furnizori din lista de mai sus (ex. Google LLC, Cloudflare, Resend, Meta Platforms, Inc., TikTok — inclusiv acces la date din state terțe în cadrul grupului TikTok) pot implica transferuri tehnice de date către Statele Unite ale Americii. Aceste transferuri sunt acoperite prin DPF, acolo unde furnizorul este certificat, și/sau prin Clauzele Contractuale Standard (SCC) aprobate de Comisia Europeană (art. 45–46 GDPR).
        </p>
      </section>

      <section id="stocare">
        <h2>5. Durata de stocare a datelor</h2>
        <ul>
          <li>
            <strong>Cont activ:</strong> păstrăm datele contului atât timp cât contul este activ.
          </li>
          <li>
            <strong>Anunțuri și mesaje după ștergerea contului:</strong> anunțurile și mesajele sunt
            șterse sau anonimizate în cel mult <strong>30 de zile</strong> de la ștergerea
            definitivă a contului.
          </li>
          <li>
            <strong>CV-ul din profil și CV-ul PDF:</strong> cât timp ai contul; le poți șterge
            oricând din /cont/cv și se șterg odată cu contul. Dacă CV-ul e vizibil pentru angajatori
            și nu intri în cont 12 luni, vizibilitatea se oprește automat.
          </li>
          <li>
            <strong>Aplicări (copia CV-ului, PDF-ul și mesajele cu firma):</strong> se șterg
            automat la 90 de zile după ce jobul expiră sau este închis; la ștergerea contului
            candidatului, în cel mult 30 de zile. Copiile deja descărcate de firmă rămân în
            răspunderea firmei.
          </li>
          <li>
            <strong>Jurnale DSA și raportări abuz:</strong> păstrate <strong>3 ani</strong> pentru
            conformitate cu Regulamentul (UE) 2022/2065 (DSA) și soluționarea contestațiilor.
          </li>
          <li>
            <strong>Documente financiar-contabile:</strong> datele aferente facturilor pentru
            promovări plătite se păstrează <strong>5–10 ani</strong>, conform Legii contabilității.
          </li>
        </ul>
      </section>

      <section id="drepturi">
        <h2>6. Drepturile tale conform GDPR</h2>
        <p>În orice moment poți exercita următoarele drepturi:</p>
        <ul>
          <li>Dreptul de acces la datele tale și dreptul la rectificarea datelor inexacte;</li>
          <li>
            Dreptul la ștergerea datelor („dreptul de a fi uitat”) și închiderea definitivă a
            contului — direct din <em>Contul meu</em> sau prin pagina publică{' '}
            <Link
              href="/stergere-cont"
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              https://zoona.ro/stergere-cont
            </Link>
            ;
          </li>
          <li>Dreptul la restricționarea prelucrării și dreptul la portabilitatea datelor;</li>
          <li>Dreptul la opoziție față de prelucrările bazate pe interes legitim;</li>
          <li>
            Dreptul de a-ți retrage consimțământul (de ex. pentru locația GPS sau cookies opționale
            în pagina{' '}
            <Link href="/cookies" className="font-semibold text-[var(--primary)] hover:underline">
              Politica de cookies
            </Link>
            ).
          </li>
        </ul>
        <p>
          Pentru exercitarea oricărui drept, trimite un email la{' '}
          <a
            href={`mailto:${LEGAL_CONFIG.contactEmail}`}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.contactEmail}
          </a>{' '}
          de pe adresa asociată contului tău. Vom răspunde în maximum 30 de zile.
        </p>
      </section>

      <section id="plangeri">
        <h2>7. Dreptul de a depune o plângere</h2>
        <p>
          Dacă consideri că prelucrarea datelor tale încalcă GDPR, ai dreptul să te adresezi
          autorității naționale de supraveghere:{' '}
          <strong>
            Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal
            (ANSPDCP)
          </strong>{' '}
          —{' '}
          <a
            href={LEGAL_CONFIG.anspdcpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            www.dataprotection.ro
          </a>
          .
        </p>
      </section>
    </LegalPageLayout>
  );
}
