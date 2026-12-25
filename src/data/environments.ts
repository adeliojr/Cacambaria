import atelierHeroImage from '../assets/images/cacambaria_atelier_hero_1798168576807.jpg';
import bibliotecaImage from '../assets/images/espaco_biblioteca_passarinho_1798168577862.jpg';
import cinemaLajeImage from '../assets/images/espaco_cinema_laje_1798168578014.jpg';
import estudioWilsonMusicaImage from '../assets/images/espaco_estudio_wilson_musica_1798212430687.jpg';
import passarinhandoCafeImage from '../assets/images/espaco_passarinhando_cafe_1798168578624.jpg';
import {EnvironmentOption} from '../types';

export const ATELIER_HERO_IMAGE = atelierHeroImage;

export const LGPD_NOTICE_TEXT =
  'Ao preencher seu cadastro, você concorda com o uso dos seus dados para controle de visitas e envio de novidades culturais';

export const ENVIRONMENTS: EnvironmentOption[] = [
  {
    id: 'biblioteca-eu-passarinho',
    name: 'Biblioteca Eu Passarinho',
    shortName: 'Biblioteca',
    description: 'Acervo literário, leitura, poesia, pesquisas e rodas de conversa.',
    image: bibliotecaImage,
    accentColor: '#144D3A',
  },
  {
    id: 'cinema-na-laje',
    name: 'Cinema na Laje',
    shortName: 'Cinema na Laje',
    description: 'Mostras independentes, sessões comentadas e cinema a céu aberto.',
    image: cinemaLajeImage,
    accentColor: '#2B4C7E',
  },
  {
    id: 'estudio-wilson-moraes',
    name: 'Estúdio Wilson Moraes',
    shortName: 'Estúdio Wilson',
    description: 'Estúdio musical: gravações, ensaios, produção e encontros sonoros.',
    image: estudioWilsonMusicaImage,
    accentColor: '#925E18',
  },
  {
    id: 'passarinhando-cafe',
    name: 'Passarinhando Café',
    shortName: 'Passarinhando',
    description: 'Café coado artesanal, encontros no pátio e pausas culturais.',
    image: passarinhandoCafeImage,
    accentColor: '#6B4423',
  },
  {
    id: 'outros',
    name: 'Outros',
    shortName: 'Outros',
    description: 'Oficinas, feiras, prestação de serviço ou uma conversa na casa.',
    accentColor: '#5C5953',
  },
];

export const OTHER_ACTIVITY_SUGGESTIONS = [
  'Oficina cultural',
  'Feira na Caçambaria',
  'Prestação de serviço',
  'Conversar com alguém da casa',
  'Entrega ou retirada de material',
];
