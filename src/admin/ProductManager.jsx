import React,{useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {ImagePlus,Trash2,Edit3,Save,RefreshCw,Plus,ArrowLeft,Eye,EyeOff,X} from 'lucide-react';

const categories=['Personalized Gifts','Neon Signs','LED Lighting','Wall Décor','Photo Frames','Custom Apparel'];
const money=n=>'Rs. '+Number(n||0).toLocaleString('en-PK');
const productCover=p=>(Array.isArray(p.image_urls)&&p.image_urls[0])||p.image_url||null;
const splitOptions=value=>String(value||'').split(',').map(v=>v.trim()).filter(Boolean);

export default function ProductManager(){
 const empty={name:'',price:'',special_price:'',category:categories[0],description:'',tag:'Made to order',is_active:true,size_enabled:false,size_text:'',color_enabled:false,color_text:''};
 const [products,setProducts]=useState([]),[form,setForm]=useState(empty),[files,setFiles]=useState([]),[colorVariants,setColorVariants]=useState([]),[sizeVariants,setSizeVariants]=useState([]),[keptImages,setKeptImages]=useState([]),[previews,setPreviews]=useState([]),[editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[view,setView]=useState('list');
 const load=async()=>{if(!supabase)return;setLoading(true);const {data,error}=await supabase.from('products').select('*').order('created_at',{ascending:false});if(error)setMessage(error.message);else setProducts(data||[]);setLoading(false);};
 useEffect(()=>{load();},[]);
 const choose=e=>{
  const picker=e.target;
  const selected=Array.from(picker.files||[]);
  picker.value='';
  if(!selected.length)return;
  const alreadySelected=keptImages.length+files.length;
  if(alreadySelected+selected.length>3){setMessage('A product can have a maximum of 3 images. You can add '+(3-alreadySelected)+' more.');return;}
  if(selected.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type))){setMessage('Only JPG, PNG and WEBP images are allowed.');return;}
  if(selected.some(f=>f.size>5*1024*1024)){setMessage('Each image must be 5 MB or smaller.');return;}
  const nextFiles=[...files,...selected];
  setFiles(nextFiles);
  setPreviews([...keptImages,...nextFiles.map(f=>URL.createObjectURL(f))]);
  setMessage('');
 };
 const removeImage=index=>{
  if(index<keptImages.length){setKeptImages(old=>old.filter((_,i)=>i!==index));setPreviews(old=>old.filter((_,i)=>i!==index));}
  else{const fileIndex=index-keptImages.length;setFiles(old=>old.filter((_,i)=>i!==fileIndex));setPreviews(old=>old.filter((_,i)=>i!==index));}
 };
 const openAdd=()=>{setEditing(null);setForm(empty);setFiles([]);setColorVariants([]);setSizeVariants([]);setKeptImages([]);setPreviews([]);setMessage('');setView('form');};
 const backToList=()=>{setView('list');setEditing(null);setForm(empty);setFiles([]);setColorVariants([]);setSizeVariants([]);setKeptImages([]);setPreviews([]);};
 const save=async e=>{e.preventDefault();setBusy(true);setMessage('');try{
   let uploaded=[];for(const file of files){const ext=file.name.split('.').pop().toLowerCase();const path='products/'+crypto.randomUUID()+'/'+Date.now()+'.'+ext;const {error}=await supabase.storage.from('product-images').upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;const {data}=supabase.storage.from('product-images').getPublicUrl(path);uploaded.push(data.publicUrl);}
   const imageUrls=[...keptImages,...uploaded].slice(0,3);
   const savedVariants=[];
   for(const variant of colorVariants.filter(v=>v.name.trim())){
    let image_url=variant.image_url||null;
    if(variant.file){const ext=variant.file.name.split('.').pop().toLowerCase();const path='color-variants/'+crypto.randomUUID()+'/'+Date.now()+'.'+ext;const {error}=await supabase.storage.from('product-images').upload(path,variant.file,{contentType:variant.file.type,upsert:false});if(error)throw error;image_url=supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;}
    savedVariants.push({name:variant.name.trim(),image_url,price_adjustment:Number(variant.price_adjustment||0)});
   }
   const payload={name:form.name.trim(),price:Number(form.price),special_price:form.special_price.trim()?Number(form.special_price):null,category:form.category,description:form.description.trim(),tag:form.tag.trim(),is_active:form.is_active,image_urls:imageUrls,image_url:imageUrls[0]||null,size_options:form.size_enabled?sizeVariants.filter(v=>v.name.trim()).map(v=>v.name.trim()):[],size_variants:form.size_enabled?sizeVariants.filter(v=>v.name.trim()).map(v=>({name:v.name.trim(),price_adjustment:Number(v.price_adjustment||0)})):[],color_options:form.color_enabled?savedVariants.map(v=>v.name):[],color_variants:form.color_enabled?savedVariants:[]};
   const result=editing?await supabase.from('products').update(payload).eq('id',editing):await supabase.from('products').insert(payload);
   if(result.error)throw result.error;await load();backToList();setMessage(editing?'Product updated successfully.':'Product added successfully.');
 }catch(err){setMessage(err.message||'Could not save product.');}finally{setBusy(false);}};
 const edit=p=>{
  const images=(p.image_urls||[]).length?p.image_urls:(p.image_url?[p.image_url]:[]);
  setEditing(p.id);setForm({name:p.name,price:String(p.price),special_price:p.special_price==null?'':String(p.special_price),category:p.category,description:p.description||'',tag:p.tag||'',is_active:p.is_active,size_enabled:(p.size_options||[]).length>0,size_text:(p.size_options||[]).join(', '),color_enabled:(p.color_options||[]).length>0,color_text:(p.color_options||[]).join(', ')});
  setFiles([]);setColorVariants((p.color_variants||[]).length?p.color_variants.map(v=>({...v,file:null,price_adjustment:Number(v.price_adjustment||0)})):((p.color_options||[]).map(name=>({name,image_url:null,file:null,price_adjustment:0}))));setSizeVariants((p.size_variants||[]).length?p.size_variants.map(v=>({...v,price_adjustment:Number(v.price_adjustment||0)})):(p.size_options||[]).map(name=>({name,price_adjustment:0})));setKeptImages(images.slice(0,3));setPreviews(images.slice(0,3));setMessage('');setView('form');
 };
 const remove=async p=>{if(!confirm('Delete '+p.name+'? This cannot be undone.'))return;const {error}=await supabase.from('products').delete().eq('id',p.id);if(error)setMessage(error.message);else{setProducts(old=>old.filter(x=>x.id!==p.id));setMessage('Product deleted.');}};
 const toggle=async p=>{const {error}=await supabase.from('products').update({is_active:!p.is_active}).eq('id',p.id);if(error)setMessage(error.message);else setProducts(old=>old.map(x=>x.id===p.id?{...x,is_active:!x.is_active}:x));};
 return <section className="product-manager">
 {view==='list'?<>
  <div className="pm-heading"><div><p className="admin-eyebrow">CATALOGUE</p><h2>All products <span className="pm-total">{products.length}</span></h2><p>Manage products, images, sizes and colours.</p></div><div className="pm-head-actions"><button className="pm-refresh" onClick={load}><RefreshCw size={15}/> Refresh</button><button className="admin-primary" onClick={openAdd}><Plus size={16}/> Add product</button></div></div>
  {message&&<p className="pm-message">{message}</p>}
  {loading?<div className="pm-empty">Loading products…</div>:products.length===0?<div className="pm-empty"><div className="pm-empty-icon"><ImagePlus size={25}/></div><h3>No products added yet</h3><p>Start by adding your first product to the store.</p><button className="admin-primary" onClick={openAdd}><Plus size={16}/> Add your first product</button></div>:
   <div className="pm-table-wrap"><table className="pm-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Options</th><th>Store status</th><th>Actions</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><div className="pm-table-product"><div className="pm-thumb">{productCover(p)?<img src={productCover(p)} alt=""/>:<ImagePlus size={17}/>}</div><div><b>{p.name}</b><small>{p.tag||'Made to order'}</small></div></div></td><td>{p.category}</td><td className="pm-price">{p.special_price!=null&&Number(p.special_price)>0&&Number(p.special_price)<Number(p.price)?<><s>{money(p.price)}</s><br/><b>{money(p.special_price)}</b></>:money(p.price)}</td><td>{(p.size_options||[]).length?'Size ':''}{(p.color_options||[]).length?'Colour':''}{!(p.size_options||[]).length&&!(p.color_options||[]).length?'—':''}</td><td><span className={p.is_active?'pm-status live':'pm-status hidden'}>{p.is_active?'Published':'Hidden'}</span></td><td><div className="pm-row-actions"><button title="Edit product" onClick={()=>edit(p)}><Edit3 size={15}/> Edit</button><button title={p.is_active?'Hide product':'Publish product'} onClick={()=>toggle(p)}>{p.is_active?<><EyeOff size={15}/> Hide</>:<><Eye size={15}/> Publish</>}</button><button className="danger" title="Delete product" onClick={()=>remove(p)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}
 </>:<>
  <div className="pm-form-top"><button className="pm-back" type="button" onClick={backToList}><ArrowLeft size={16}/> Back to products</button><div><p className="admin-eyebrow">PRODUCT CATALOGUE</p><h2>{editing?'Edit product':'Add new product'}</h2><p>Set up product details and customer selections.</p></div></div>
  {message&&<p className="pm-message">{message}</p>}
  <form className="pm-form pm-form-page" onSubmit={save}>
   <div className="pm-form-grid">
    <label>Product name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Enter product name"/></label>
    <label>Regular Price (PKR)<input required min="0" step="1" type="number" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} placeholder="e.g. 2500"/></label>
    <label>Special Price / Sale Price (optional)<input min="0" step="1" type="number" value={form.special_price} onChange={e=>setForm({...form,special_price:e.target.value})} placeholder="Leave blank for no sale"/><small>Enter a lower price to show a sale. Leave blank to use the regular price.</small></label>
    <label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Product tag<input value={form.tag} onChange={e=>setForm({...form,tag:e.target.value})} placeholder="Bestseller / Made to order"/></label>
    <label className="pm-description-field">Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Describe this product..."/></label>
   </div>
   <div className="pm-option-panel">
    <div className="pm-option-title"><b>Customer product selections</b><small>Turn on only the options customers should choose for this product.</small></div>
    <label className="pm-option-toggle"><input type="checkbox" checked={form.size_enabled} onChange={e=>setForm({...form,size_enabled:e.target.checked})}/> Enable size selection</label>
    {form.size_enabled&&<div className="pm-option-input"><small>Add each size and its price adjustment. Use 0 when all sizes have the same price.</small>{sizeVariants.map((variant,index)=><div key={index} className="pm-color-variant-row"><input aria-label="Size name" value={variant.name} onChange={e=>setSizeVariants(old=>old.map((v,i)=>i===index?{...v,name:e.target.value}:v))} placeholder="e.g. Large"/><input aria-label="Size price adjustment" type="number" step="1" value={variant.price_adjustment} onChange={e=>setSizeVariants(old=>old.map((v,i)=>i===index?{...v,price_adjustment:e.target.value}:v))} placeholder="+/- Price"/><button type="button" onClick={()=>setSizeVariants(old=>old.filter((_,i)=>i!==index))}>Remove</button></div>)}<button type="button" className="pm-add-color" onClick={()=>setSizeVariants(old=>[...old,{name:'',price_adjustment:0}])}>+ Add another size</button><small>Positive = add to price · Negative = reduce price · 0 = same price.</small></div>}
    <label className="pm-option-toggle"><input type="checkbox" checked={form.color_enabled} onChange={e=>setForm({...form,color_enabled:e.target.checked})}/> Enable colour selection</label>
    {form.color_enabled&&<div className="pm-option-input"><small>Add each colour separately, attach its image and set its price adjustment. Use 0 for same price.</small>{colorVariants.map((variant,index)=><div key={index} className="pm-color-variant-row"><input aria-label="Colour name" value={variant.name} onChange={e=>setColorVariants(old=>old.map((v,i)=>i===index?{...v,name:e.target.value}:v))} placeholder="e.g. Black"/><label className="pm-color-image">{variant.file?.name|| (variant.image_url?'Image selected':'Choose colour image')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setMessage('Colour image must be JPG, PNG or WEBP and 5 MB or smaller.');return;}setColorVariants(old=>old.map((v,i)=>i===index?{...v,file,image_url:null}:v));}}/></label><input aria-label="Colour price adjustment" type="number" step="1" value={variant.price_adjustment??0} onChange={e=>setColorVariants(old=>old.map((v,i)=>i===index?{...v,price_adjustment:e.target.value}:v))} placeholder="+/- Price"/>{(variant.file||variant.image_url)&&<img className="pm-color-preview" src={variant.file?URL.createObjectURL(variant.file):variant.image_url} alt="Colour preview"/>}<button type="button" onClick={()=>setColorVariants(old=>old.filter((_,i)=>i!==index))}>Remove</button></div>)}<button type="button" className="pm-add-color" onClick={()=>setColorVariants(old=>[...old,{name:'',image_url:null,file:null,price_adjustment:0}])}>+ Add another colour</button></div>}
   </div>
   <div className="pm-upload"><ImagePlus size={22}/><span>Product images ({previews.length}/3)</span><small>Upload up to 3 JPG, PNG or WEBP images · Maximum 5 MB each</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={previews.length>=3} onChange={choose}/></div>
   {previews.length>0&&<div className="pm-previews">{previews.map((src,i)=><div className="pm-preview-item" key={src+'-'+i}><img src={src} alt={'Product preview '+(i+1)}/><button type="button" onClick={()=>removeImage(i)} aria-label="Remove image"><X size={14}/></button></div>)}</div>}
   <label className="pm-active"><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form,is_active:e.target.checked})}/> Publish product on website</label>
   <div className="pm-form-footer"><button className="admin-primary" disabled={busy}><Save size={16}/>{busy?'Saving product…':editing?'Update product':'Save product'}</button><button type="button" onClick={backToList}>Cancel</button></div>
  </form>
 </>}
 </section>;
}
