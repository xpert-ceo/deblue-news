# DEBLUE — Digital News Publication

A mobile-first, single-publisher digital newsroom. Readers browse without accounts; only the administrator can publish.

## Included
- BBC-inspired responsive homepage, breaking strip, featured and latest stories
- Category pages, search and individual article pages
- Private publisher login, drafts, publishing, editing and deletion
- Signed Cloudinary image uploads
- MongoDB article storage
- SEO metadata and NewsArticle structured data
- Dynamic XML sitemap (`/api/sitemap.xml`) and RSS (`/api/rss.xml`)
- About, contact, editorial standards, corrections and privacy pages

## Free Vercel URL
A custom domain is not required. Vercel assigns a URL such as `your-project.vercel.app`. Once Vercel assigns it, set `SITE_URL` to that exact URL. The app can later move to `deblue.com` without changing its architecture.

## Deploy
1. Create a MongoDB Atlas cluster and database user. Use a strong unique password. Configure Atlas network access to allow Vercel connections.
2. Create a Cloudinary account and copy the cloud name, API key and API secret.
3. Create a GitHub repository called `deblue`, then upload the contents of this ZIP to its root.
4. Import the repository into Vercel. Build command: `npm run build`; output directory: `dist`.
5. Add these Vercel environment variables: `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (recommended) or `ADMIN_PASSWORD`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `SITE_URL`.
6. Deploy. Visit `/api/health`, `/admin/login`, `/api/sitemap.xml` and `/api/rss.xml` to verify.

Generate a bcrypt hash for your admin password with Node after dependencies are installed: `node -e "const b=require('bcryptjs'); console.log(b.hashSync('YOUR-STRONG-PASSWORD',12))"`. Set it as `ADMIN_PASSWORD_HASH`; leave `ADMIN_PASSWORD` empty. Never commit `.env` or expose secrets in frontend code.

## Editorial responsibility
The software does not create or verify news. The publisher must check every fact, name, quote, date, source and image right before publication. Replace `newsroom@deblue.com` with an email address you control. Privacy and editorial-policy copy is starter text and must be adapted to actual practices and jurisdiction. Login throttling is best-effort in-memory; add a shared rate-limit store or WAF before high-traffic use. Google indexing and ranking are not guaranteed.
