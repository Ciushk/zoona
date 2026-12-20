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
  { id: 'imputerniciti', title: '3. Destinatari și transferuri SEE' },
  { id: 'stocare', title: '4. Durata de stocare' },
  { id: 'drepturi', title: '5. Drepturile tale (GDPR)' },
  { id: 'plangeri', title: '6. Autoritatea de supraveghere' },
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
            <strong>Locația GPS a dispozitivului:</strong> este accesată exclusiv cu permisiunea
            expresă acordată în browser, pentru a identifica orașul apropiat și a filtra anunțurile
            pe rază. Coordonatele nu sunt vândute și nu sunt folosite pentru urmărire publicitară.
            Temei: consimțământ (art. 6 alin. 1 lit. a).
          </li>
          <li>
            <strong>Mesaje chat și evaluări:</strong> mesajele trimise între utilizatori prin chat-ul
            intern și evaluările `/10` aferente tranzacțiilor finalizate. Temei: executarea
            contractului și interes legitim pentru prevenirea fraudelor (art. 6 alin. 1 lit. b și f).
          </li>
          <li>
            <strong>Plăți pentru promovări opționale:</strong> plățile sunt procesate exclusiv de{' '}
            <strong>{LEGAL_CONFIG.paymentProcessor}</strong>; Zoona{' '}
            <strong>nu stochează numere de card</strong> sau coduri CVV, ci doar identificatorul
            tranzacției, pachetul achiziționat și datele de facturare. Temei: executarea
            contractului și obligație legală fiscală (art. 6 alin. 1 lit. b și c).
          </li>
          <li>
            <strong>Securitate și protecție anti-bot:</strong> verificări Google reCAPTCHA la
            înregistrare și jurnalizarea raportărilor DSA. Temei: interes legitim și obligație legală
            (art. 6 alin. 1 lit. c și f).
          </li>
        </ul>
      </section>

      <section id="imputerniciti">
        <h2>3. Destinatari, împuterniciți și transferuri internaționale</h2>
        <p>
          Nu vindem datele tale personale și nu le cedăm către terți în scopuri de marketing.
          Folosim exclusiv furnizori de infrastructură de încredere:
        </p>
        <ul>
          <li>
            <strong>Google Cloud / Firebase</strong> (găzduire aplicație în regiunea{' '}
            <code>europe-west4</code> — Olanda, autentificare Firebase Auth și bază de date Cloud
            Firestore);
          </li>
          <li>
            <strong>{LEGAL_CONFIG.paymentProcessor}</strong> (procesarea securizată a plăților
            pentru pachetele de promovare);
          </li>
          <li>
            <strong>Google reCAPTCHA</strong> (protecția formularelor împotriva traficului automat
            și spam-ului).
          </li>
        </ul>
        <p>
          Atunci când furnizorii tehnici implică prelucrări în afara Spațiului Economic European
          (SEE), transferurile sunt acoperite prin mecanisme recunoscute de Comisia Europeană
          (EU–US Data Privacy Framework și/sau Clauze Contractuale Standard — SCC).
        </p>
      </section>

      <section id="stocare">
        <h2>4. Durata de stocare a datelor</h2>
        <ul>
          <li>
            <strong>Cont activ:</strong> păstrăm datele contului atât timp cât contul este activ.
          </li>
          <li>
            <strong>Anunțuri și mesaje:</strong> anunțurile șterse sau expirate și conversațiile
            aferente sunt eliminate sau anonimizate într-un termen rezonabil după ștergerea contului,
            cu excepția cazurilor necesare soluționării unor sesizări de fraudă sau obligațiilor DSA.
          </li>
          <li>
            <strong>Documente financiar-contabile:</strong> datele aferente facturilor pentru
            promovări plătite se păstrează conform legislației fiscale din România (5–10 ani).
          </li>
        </ul>
      </section>

      <section id="drepturi">
        <h2>5. Drepturile tale conform GDPR</h2>
        <p>În orice moment poți exercita următoarele drepturi:</p>
        <ul>
          <li>Dreptul de acces la datele tale și dreptul la rectificarea datelor inexacte;</li>
          <li>
            Dreptul la ștergerea datelor („dreptul de a fi uitat”) și închiderea definitivă a
            contului;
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
        <h2>6. Dreptul de a depune o plângere</h2>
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
