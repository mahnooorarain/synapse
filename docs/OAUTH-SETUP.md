# Continue with Google / GitHub — Setup Guide (Roman Urdu)

SYNAPSE mein Google aur GitHub sign-in ka asal OAuth code laga hua hai.
Lekin ye tab chalega jab tum Google aur GitHub par apni app bana kar
Client ID aur Client Secret `backend/.env` mein dalo gi. Jab tak ye nahi
dala, login/register page par buttons **"Setup required"** ke sath disabled
rahenge — ye fake login nahi hai, sach mein setup chahiye.

**Sab se zaroori baat:** Client Secret sirf `backend/.env` mein dalna hai.
Chat mein, GitHub par, screenshot mein, ya frontend code mein kabhi nahi.

---

## Pehle ye samajh lo

OAuth mein teen cheezein hoti hain:

1. **Client ID** — tumhari app ki pehchan (ye public ho sakti hai).
2. **Client Secret** — tumhari app ka password (ye secret hai).
3. **Redirect URI** — Google/GitHub login ke baad user ko wapas kis address
   par bheje. Ye bilkul exact likhna parta hai, ek slash ka farq bhi error
   deta hai.

Local computer ke liye redirect URIs ye hain:

```
http://localhost:3000/api/auth/oauth/google/callback
http://localhost:3000/api/auth/oauth/github/callback
```

Note karo: port **3000** hai (backend), 5173 nahi (frontend).

---

## Hissa 1: Google setup (5 minute)

1. Browser mein kholo: **https://console.cloud.google.com/**
2. Apne Google account se login karo.
3. Upar project wale dropdown se **New Project** banao, naam `SYNAPSE` rakho,
   **Create** dabao. Phir wahi project select karo.
4. Left menu mein **APIs & Services → OAuth consent screen** kholo.
5. User type mein **External** select karke **Create** dabao.
6. App name `SYNAPSE`, apni email dono jagah (support email aur developer
   contact) likho, **Save and Continue** dabate jao. Scopes wale page par
   kuch change nahi karna.
7. **Test users** wale page par apni Gmail add karo (warna Google login
   rok dega kyunki app abhi testing mode mein hai).
8. Ab **APIs & Services → Credentials** kholo.
9. **Create Credentials → OAuth client ID** dabao.
10. Application type: **Web application**. Naam: `SYNAPSE Web`.
11. **Authorized redirect URIs** mein **Add URI** karke ye exact likho:
    `http://localhost:3000/api/auth/oauth/google/callback`
12. **Create** dabao. Ek box mein **Client ID** aur **Client Secret**
    ayenge. Dono copy kar lo (secret dobara bhi wahi se mil sakta hai).

## Hissa 2: GitHub setup (3 minute)

1. Browser mein kholo: **https://github.com/settings/developers**
2. **OAuth Apps** tab mein **New OAuth App** dabao.
3. Ye bhoro:
   - Application name: `SYNAPSE`
   - Homepage URL: `http://localhost:5173`
   - Authorization callback URL:
     `http://localhost:3000/api/auth/oauth/github/callback`
4. **Register application** dabao.
5. Wahan **Client ID** nazar ayega. **Generate a new client secret** dabao
   aur secret copy kar lo. Ye secret sirf ek dafa dikhta hai, foran
   `.env` mein dal do.

## Hissa 3: Values .env mein dalna

1. File Explorer mein `Desktop\synapse\backend` folder kholo.
2. `.env` file Notepad mein kholo (right-click → Open with → Notepad).
3. File ke aakhir mein ye lines add karo, apni values ke sath:

```
GOOGLE_CLIENT_ID=yahan-google-client-id
GOOGLE_CLIENT_SECRET=yahan-google-client-secret
GITHUB_CLIENT_ID=yahan-github-client-id
GITHUB_CLIENT_SECRET=yahan-github-client-secret
OAUTH_REDIRECT_BASE=http://localhost:3000/api/auth/oauth
FRONTEND_URL=http://localhost:5173
```

4. Save karo (Ctrl+S), Notepad band karo.
5. Backend restart karo: backend terminal mein **Ctrl+C**, phir
   `npm run start:dev`.
6. Browser mein `http://localhost:5173/login` kholo aur **Ctrl+Shift+R**
   dabao. Ab "Setup required" ghayab hona chahiye aur buttons chalenge.
7. **Continue with Google** dabao — Google account select karo — tum
   seedha dashboard par aa jao gi. GitHub ke sath bhi aisa hi hoga.

Agar usi email ka account pehle se bana hai to wahi account khulega.
Naya email hoga to naya Analyst account ban jayega.

## Jab deploy karo (production)

Deploy ke baad sirf do cheezein badalni hain:

1. Google aur GitHub dono jagah ek aur redirect URI add karo, apne asal
   backend address ke sath, masalan:
   - `https://tumhara-backend.onrender.com/api/auth/oauth/google/callback`
   - `https://tumhara-backend.onrender.com/api/auth/oauth/github/callback`
2. Render (backend) ki Environment settings mein ye values dalo:
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
   - `OAUTH_REDIRECT_BASE=https://tumhara-backend.onrender.com/api/auth/oauth`
   - `FRONTEND_URL=https://tumhari-website.vercel.app` (aakhir mein slash nahi)

## Aam errors

- **redirect_uri_mismatch (Google):** redirect URI exact nahi likha.
  Upar wala address copy karke dobara check karo, port 3000 hai.
- **Access blocked / app not verified:** OAuth consent screen mein apni
  Gmail Test users mein add nahi ki. Hissa 1 ka step 7 karo.
- **Button par ab bhi "Setup required" hai:** ya to `.env` save nahi hua,
  ya backend restart nahi hua, ya values ke aas paas khaali jagah hai.
  Backend restart karke page hard refresh (Ctrl+Shift+R) karo.
- **GitHub email error:** GitHub account ki email private hai aur verified
  nahi. GitHub Settings → Emails mein email verify karo.

## Viva mein sir poochein to

"Sir, sign-in supports email/password plus Google and GitHub OAuth using
the authorization-code flow. The backend exchanges the code for the
provider profile, finds or creates the user by verified email, and issues
the same JWT as the normal login. Client secrets stay in the backend
environment only."
