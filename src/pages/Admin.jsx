import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Plus,
  LogOut,
  ImagePlus,
  Save,
  Eye,
  Trash2,
  X,
} from "lucide-react";

import { request } from "../lib/api";
import { categories } from "../data";

const blank = {
  title: "",
  subtitle: "",
  slug: "",
  category: "World",
  image: "",
  imageAlt: "",
  excerpt: "",
  content: "",
  author: "DEBLUE Newsroom",
  status: "draft",
  breaking: false,
  featured: false,
  seoTitle: "",
  seoDescription: "",
};

export default function Admin() {
  const nav = useNavigate();

  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const token = localStorage.getItem("deblue_admin_token");

  async function load() {
    const data = await request("/api/admin/articles");
    setItems(data.articles || []);
  }

  useEffect(() => {
    if (!token) {
      nav("/admin/login");
      return;
    }

    load().catch((error) => {
      if (error.status === 401) {
        localStorage.removeItem("deblue_admin_token");
        nav("/admin/login");
        return;
      }

      setMessage(
        error.message ||
          "Unable to load articles. Your session is still active."
      );
    });
  }, []);

  function change(key, value) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function edit(item) {
    setForm({
      ...blank,
      ...item,
      id: item.id,
    });

    setEditing(true);
    setMessage("");
    window.scrollTo(0, 0);
  }

  function fresh() {
    setForm(blank);
    setEditing(true);
    setMessage("");
  }

  async function save(status = form.status) {
    setBusy(true);
    setMessage("");

    try {
      const data = await request("/api/admin/articles", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          status,
        }),
      });

      setForm(blank);
      setEditing(false);

      await load();

      setMessage(
        `"${data.article.title}" saved as ${status}.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file) {
    if (!file) return;

    setUploading(true);
    setMessage("");

    try {
      const signature = await request(
        "/api/admin/cloudinary-signature",
        {
          method: "POST",
          body: "{}",
        }
      );

      const body = new FormData();

      body.append("file", file);
      body.append("api_key", signature.apiKey);
      body.append("timestamp", signature.timestamp);
      body.append("folder", signature.folder);
      body.append("signature", signature.signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`,
        {
          method: "POST",
          body,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error?.message || "Image upload failed."
        );
      }

      change("image", data.secure_url);
      setMessage("Image uploaded successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function remove(item) {
    if (
      !confirm(
        `Delete "${item.title}"? This cannot be undone.`
      )
    ) {
      return;
    }

    try {
      await request(
        `/api/admin/articles/${item.id}`,
        {
          method: "DELETE",
        }
      );

      await load();
      setMessage("Article deleted.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  function logout() {
    localStorage.removeItem("deblue_admin_token");
    nav("/admin/login");
  }

  return (
    <div className="admin-page">
      <div className="admin-top">
        <div className="container admin-top-inner">
          <Link to="/" className="wordmark">
            DEBLUE<span>.</span>
          </Link>

          <div>
            <span className="admin-label">
              PUBLISHER CMS
            </span>

            <button
              className="text-button"
              onClick={logout}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </div>
      </div>

      <div className="container admin-content">
        <div className="admin-heading">
          <div>
            <div className="eyebrow">
              NEWSROOM CONTROL
            </div>

            <h1>Publisher dashboard</h1>

            <p>
              Write, manage and publish DEBLUE stories.
            </p>
          </div>

          <button
            className="primary-button"
            onClick={fresh}
          >
            <Plus size={18} />
            New article
          </button>
        </div>

        {message && (
          <div className="notice">{message}</div>
        )}

        {editing && (
          <section className="editor-panel">
            <div className="editor-head">
              <h2>
                {form.id ? "Edit article" : "Create article"}
              </h2>

              <button
                className="icon-button"
                onClick={() => setEditing(false)}
              >
                <X />
              </button>
            </div>

            <div className="editor-grid">
              <label className="wide">
                Headline *
                <input
                  value={form.title}
                  onChange={(e) =>
                    change("title", e.target.value)
                  }
                  placeholder="Write a clear, accurate headline"
                />
              </label>

              <label className="wide">
                Subtitle
                <input
                  value={form.subtitle}
                  onChange={(e) =>
                    change("subtitle", e.target.value)
                  }
                  placeholder="A short summary beneath the headline"
                />
              </label>

              <label>
                Category
                <select
                  value={form.category}
                  onChange={(e) =>
                    change("category", e.target.value)
                  }
                >
                  {categories.map((category) => (
                    <option key={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                URL slug
                <input
                  value={form.slug}
                  onChange={(e) =>
                    change("slug", e.target.value)
                  }
                  placeholder="Leave blank to generate from headline"
                />
              </label>

              <label className="wide">
                Featured image
                <input
                  value={form.image}
                  onChange={(e) =>
                    change("image", e.target.value)
                  }
                  placeholder="Image URL appears here after upload"
                />
              </label>

              <label className="wide upload-box">
                <ImagePlus />

                <span>
                  {uploading
                    ? "Uploading image..."
                    : "Choose image from your phone"}
                </span>

                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={(e) =>
                    upload(e.target.files?.[0])
                  }
                />
              </label>

              {form.image && (
                <div className="image-preview wide">
                  <img
                    src={form.image}
                    alt="Article preview"
                  />
                </div>
              )}

              <label className="wide">
                Image description
                <input
                  value={form.imageAlt}
                  onChange={(e) =>
                    change("imageAlt", e.target.value)
                  }
                  placeholder="Describe the image"
                />
              </label>

              <label className="wide">
                Short excerpt
                <textarea
                  rows="2"
                  value={form.excerpt}
                  onChange={(e) =>
                    change("excerpt", e.target.value)
                  }
                  placeholder="Short description for story cards"
                />
              </label>

              <label className="wide">
                Article body *
                <textarea
                  className="body-input"
                  rows="14"
                  value={form.content}
                  onChange={(e) =>
                    change("content", e.target.value)
                  }
                  placeholder="Write the article. Separate paragraphs with a blank line."
                />
              </label>

              <label>
                Byline
                <input
                  value={form.author}
                  onChange={(e) =>
                    change("author", e.target.value)
                  }
                />
              </label>

              <label>
                SEO title
                <input
                  value={form.seoTitle}
                  onChange={(e) =>
                    change("seoTitle", e.target.value)
                  }
                  placeholder="Optional search title"
                />
              </label>

              <label className="wide">
                SEO description
                <textarea
                  rows="2"
                  value={form.seoDescription}
                  onChange={(e) =>
                    change("seoDescription", e.target.value)
                  }
                  placeholder="A concise description for search engines"
                />
              </label>

              <div className="check-row wide">
                <label>
                  <input
                    type="checkbox"
                    checked={form.breaking}
                    onChange={(e) =>
                      change("breaking", e.target.checked)
                    }
                  />
                  Breaking news
                </label>

                <label>
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) =>
                      change("featured", e.target.checked)
                    }
                  />
                  Featured story
                </label>
              </div>
            </div>

            <div className="editor-actions">
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() => save("draft")}
              >
                <Save size={16} />
                Save draft
              </button>

              <button
                className="primary-button"
                disabled={busy}
                onClick={() => save("published")}
              >
                <Eye size={16} />
                {busy ? "Saving..." : "Publish article"}
              </button>
            </div>
          </section>
        )}

        <section className="manage-panel">
          <div className="manage-head">
            <h2>Your articles</h2>
            <span>{items.length} total</span>
          </div>

          {items.length ? (
            <div className="article-table">
              {items.map((item) => (
                <div
                  className="article-row"
                  key={item.id}
                >
                  <div className="article-row-main">
                    <span
                      className={`status-pill ${item.status}`}
                    >
                      {item.status}
                    </span>

                    <b>{item.title}</b>

                    <small>
                      {item.category} · Updated{" "}
                      {new Date(
                        item.updatedAt
                      ).toLocaleDateString()}
                    </small>
                  </div>

                  <div className="row-actions">
                    <button onClick={() => edit(item)}>
                      Edit
                    </button>

                    {item.status === "published" && (
                      <a
                        href={`/news/${item.slug}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View
                      </a>
                    )}

                    <button
                      className="delete-button"
                      onClick={() => remove(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">
              No articles yet. Create your first story.
            </div>
          )}
        </section>

        <p className="admin-footnote">
          Verify names, dates, claims, images and sources
          before publishing.
        </p>
      </div>
    </div>
  );
}
