import { useEffect,useState } from "react";
import { useParams } from "react-router-dom";
import StoryCard from "../components/StoryCard";
import { request } from "../lib/api";
export default function Category(){const {category}=useParams(),name=decodeURIComponent(category);const [items,setItems]=useState([]);useEffect(()=>{request(`/api/articles?category=${encodeURIComponent(name)}&limit=50`).then(d=>setItems(d.articles||[])).catch(()=>setItems([]));},[name]);return <div className="container page-space"><div className="section-heading"><span>{name.toUpperCase()}</span><span className="red-rule"/></div><h1 className="page-title">{name}</h1>{items.length?<div className="story-grid">{items.map(s=><StoryCard key={s.slug} story={s}/>)}</div>:<div className="empty-note">No published stories in this section yet.</div>}</div>}
