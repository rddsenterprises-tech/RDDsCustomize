import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Mail, RefreshCw, Search, CheckCircle2 } from 'lucide-react';

export default function AdminContactMessages() {
  const [messages,setMessages] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [query,setQuery] = useState('');
  const loadMessages = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    const {data,error:err} = await supabase.from('contact_messages').select('*').order('created_at',{ascending:false}).limit(500);
    if (err) setError(err.message);
    else setMessages(data || []);
    setLoading(false);
  },[]);
  useEffect(()=>{loadMessages();},[loadMessages]);
  const updateStatus = async (id,status) => {
    const {error:err} = await supabase.from('contact_messages').update({status}).eq('id',id);
    if (err) setError(err.message);
    else setMessages(old=>old.map(item=>item.id===id?{...item,status}:item));
  };
  const visible = useMemo(()=>messages.filter(item=>
    [item.name,item.email,item.phone,item.subject,item.message].join(' ').toLowerCase().includes(query.toLowerCase())
  ),[messages,query]);
  return <div className="contact-inbox-page">
    <div className="page-heading"><div><p className="admin-eyebrow">CUSTOMER SUPPORT</p><h1>Contact messages</h1><p>Messages submitted through the website contact form.</p></div><button className="refresh-button" onClick={loadMessages}><RefreshCw size={16}/> Refresh</button></div>
    <section className="orders-panel">
      <div className="orders-panel-head"><div><h2>Inbox</h2><p>{messages.filter(item=>item.status==='New').length} new · {messages.length} total messages</p></div><span className="order-count">{visible.length} messages</span></div>
      <label className="admin-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, email, subject or message"/></label>
      {error && <div className="admin-error page-error">{error}</div>}
      {loading ? <div className="admin-empty">Loading messages…</div> : visible.length===0 ? <div className="admin-empty"><Mail size={34}/><h3>No messages yet</h3><p>New customer inquiries will appear here.</p></div> :
        <div className="admin-order-list">{visible.map(item=><article className="admin-order contact-message-card" key={item.id}>
          <div className="order-card-head"><div><b>{item.subject}</b><small>{new Date(item.created_at).toLocaleString('en-PK')}</small></div><span className={`contact-status ${item.status.toLowerCase()}`}>{item.status}</span></div>
          <div className="order-customer"><b>{item.name}</b><a href={`mailto:${item.email}`}>{item.email}</a>{item.phone && <a href={`tel:${item.phone}`}>{item.phone}</a>}</div>
          <p className="contact-message-body">{item.message}</p>
          <div className="order-controls"><label>Message status<select value={item.status} onChange={e=>updateStatus(item.id,e.target.value)}><option>New</option><option>Read</option><option>Replied</option></select></label><a className="refresh-button" href={`mailto:${item.email}?subject=${encodeURIComponent('Re: '+item.subject)}`}><Mail size={15}/> Reply by email</a></div>
        </article>)}</div>}
    </section>
  </div>;
}
