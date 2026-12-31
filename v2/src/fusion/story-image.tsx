import { useState } from 'react';
import type { Story } from '../shared/edition';
import { displayStoryPhoto } from '../shared/story-photos';

export function StoryImage({story,className='',eager=false}:{story:Story;className?:string;eager?:boolean}){
  const photo=displayStoryPhoto(story);
  const [failed,setFailed]=useState<string|null>(null);
  if(!photo||failed===photo.url)return <span className={'storyPhotoBlank '+className} role="img" aria-label="Sin foto verificada"><span>Sin foto verificada</span></span>;
  return <img className={className} src={photo.url} alt={'Imagen publicada por '+photo.source+' para su noticia'} title={'Imagen: '+photo.source+' · '+photo.title} loading={eager?'eager':'lazy'} referrerPolicy="no-referrer" onError={()=>setFailed(photo.url)}/>;
}
