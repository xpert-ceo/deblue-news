import { Link } from "react-router-dom";
import { imageUrl } from "../lib/api";
export default function StoryCard({ story, compact=false }) {
  return <article className={`story-card ${compact ? "story-compact" : ""}`}>
    <Link to={`/news/${story.slug}`} className="story-image-wrap">
      {story.image ? <img src={imageUrl(story.image, compact ? 500 : 900)} alt={story.imageAlt || story.title} loading="lazy"/> : <div className="image-placeholder">DEBLUE</div>}
    </Link>
    <div className="story-copy">
      <Link className="eyebrow" to={`/category/${encodeURIComponent(story.category)}`}>{story.category}</Link>
      <h2><Link to={`/news/${story.slug}`}>{story.title}</Link></h2>
      {!compact && story.subtitle && <p>{story.subtitle}</p>}
      <div className="story-meta">{story.author || "DEBLUE Newsroom"} <span>·</span> {story.publishedAt ? new Date(story.publishedAt).toLocaleDateString() : "Latest"}</div>
    </div>
  </article>;
}
