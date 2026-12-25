# DEBLUE launch checklist
- [ ] Create MongoDB Atlas cluster and user
- [ ] Create Cloudinary account
- [ ] Create GitHub repository `deblue` and upload ZIP contents to repository root
- [ ] Import repository into Vercel and add environment variables
- [ ] Deploy and set `SITE_URL` to the assigned `.vercel.app` URL, then redeploy
- [ ] Confirm `/api/health` and `/admin/login`
- [ ] Test image upload, draft save and article publishing
- [ ] Confirm `/api/sitemap.xml` and `/api/rss.xml`
- [ ] Replace placeholder newsroom email
- [ ] Remove test content and verify editorial policies before public announcement
- [ ] Add site to Google Search Console and submit sitemap

Never commit `.env` or expose MongoDB, JWT or Cloudinary secrets in browser code.
