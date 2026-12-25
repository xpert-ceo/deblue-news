import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import StoryCard from "../components/StoryCard";
import { request, imageUrl } from "../lib/api";

export default function Article(){
 const {slug}=useParams(),[story,setStory]=useState(null),[related,setRelated]=useState([]),[error,setError]=useState("");
 useEffect(()=>{request(`/api/articles/${slug}`).then(d=>{setStory(d.article);return request(`/api/articles?category=${encodeURIComponent(d.article.category)}&limit=5`)}).then(d=>setRelated(d.articles||[])).catch(e=>setError(e.message));},[slug]);
 if(error)return <div className="container page-space"><h1>Story not found</h1><p>{error}</p><Link to="/">Return to DEBLUE</Link></div>;
 if(!story)return <div className="container page-space">Loading story…</div>;
 const title=story.seoTitle||story.title, desc=story.seoDescription||story.excerpt||story.subtitle;
 return <div className="container article-layout">
  <Helmet><title>{title} | DEBLUE</title><meta name="description" content={desc}/><link rel="canonical" href={`${import.meta.env.VITE_SITE_URL||"https://deblue-news.vercel.app"}/news/${story.slug}`}/><meta property="og:type" content="article"/><meta property="og:title" content={title}/><meta property="og:description" content={desc}/>{story.image&&<meta property="og:image" content={story.image}/>}<script type="application/ld+json">{JSON.stringify({"@context":"https://schema.org","@type":"NewsArticle","headline":story.title,"description":desc,"image":story.image?[story.image]:[],"datePublished":story.publishedAt,"dateModified":story.updatedAt,"author":{"@type":"Organization","name":story.author||"DEBLUE Newsroom"},"publisher":{"@type":"Organization","name":"DEBLUE"}})}</script></Helmet>
  <article className="article-main"><div className="article-breadcrumb"><Link to="/">Home</Link> / <Link to={`/category/${story.category}`}>{story.category}</Link></div><div className="eyebrow">{story.category}</div><h1 className="article-title">{story.title}</h1>{story.subtitle&&<p className="article-subtitle">{story.subtitle}</p>}<div className="article-byline">By <b>{story.author||"DEBLUE Newsroom"}</b><span>·</span>{story.publishedAt?new Date(story.publishedAt).toLocaleString():""}</div>
  {story.image&&<figure className="article-hero"><img src={imageUrl(story.image,1400)} alt={story.imageAlt||story.title}/>{story.imageAlt&&<figcaption>{story.imageAlt}</figcaption>}</figure>}
  <div className="article-body">{story.content.split(/\n{2,}/).map((p,i)=><p key={i}>{p}</p>)}</div><div className="article-end">DEBLUE · Independent news, global perspective</div></article>
  <aside className="article-related"><div className="side-heading">RELATED STORIES</div>{related.filter(x=>x.slug!==slug).slice(0,4).map(x=><StoryCard key={x.slug} story={x} compact/>)}</aside>
 </div>
}
