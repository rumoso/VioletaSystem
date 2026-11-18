import { Component, ElementRef, Inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { FaceReferenceService } from 'src/app/protected/services/face-reference.service';
import { FaceRecognitionService } from 'src/app/protected/services/face-recognition.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';

// Foto de perfil del usuario (analisis/042): la que se muestra en el
// checador y al identificarse con Face ID. Se toma con la cámara o se
// elige un archivo; se recorta cuadrada (zoom y encuadre) y se guarda a
// 400 px. No tiene que ver con el reconocimiento: la miniatura del Face ID
// se registra aparte, con prueba de vida. La cámara de aquí no usa face-api.

const LADO_FOTO = 400;
// El servidor acepta hasta ~450 KB: si el jpeg sale más grande se baja la
// calidad antes de mandarlo.
const MAX_FOTO_BYTES = 450 * 1024;
const CALIDADES_JPG = [0.85, 0.75, 0.65, 0.55];
const MAX_ARCHIVO_BYTES = 15 * 1024 * 1024;

@Component({
  selector: 'app-foto-perfil',
  templateUrl: './foto-perfil.component.html',
  styleUrls: ['./foto-perfil.component.css']
})
export class FotoPerfilComponent implements OnInit, OnDestroy {

  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('archivo') archivoRef?: ElementRef<HTMLInputElement>;

  idUser: number = 0;
  nombre: string = '';

  paso: 'ELEGIR' | 'CAMARA' | 'AJUSTAR' = 'ELEGIR';
  mensaje: string = '';
  bGuardando: boolean = false;
  bAbriendoCamara: boolean = false;

  // Recorte: zoom 1..3; encuadre -1..1 en cada eje.
  zoom: number = 1;
  desX: number = 0;
  desY: number = 0;
  preview: string = '';

  private img: HTMLImageElement | null = null;
  private stream: MediaStream | null = null;
  private deviceIdPreferido: string | null = null;

  constructor(
    private dialogRef: MatDialogRef<FotoPerfilComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private faceRecognitionServ: FaceRecognitionService
    , private faceReferenceServ: FaceReferenceService
    , private servicesGServ: ServicesGService
    , private authServ: AuthService
    ) { }

  ngOnInit(): void {

    this.idUser = this.ODataP?.idUser || 0;
    this.nombre = this.ODataP?.nombre || '';

    // La misma cámara que eligió este usuario para el Face ID.
    this.faceReferenceServ.CGetCameraPreference( this.authServ.getIdUserSession() )
      .subscribe({
        next: (resp: ResponseGet) => {
          this.deviceIdPreferido = (resp.status === 0 && resp.data) ? resp.data.deviceId : null;
        },
        error: () => { this.deviceIdPreferido = null; }
      });

  }

  ngOnDestroy(): void {
    this.fn_apagarCamara();
  }

  fn_close( bGuardo: boolean = false ) {
    this.fn_apagarCamara();
    this.dialogRef.close( bGuardo );
  }

  // ── Archivo ──

  fn_elegirArchivo() {
    this.archivoRef?.nativeElement.click();
  }

  fn_archivoElegido( ev: Event ) {

    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';

    if ( !f ) {
      return;
    }

    if ( !/^image\/(jpeg|png|webp)$/.test( f.type ) ) {
      this.mensaje = 'Elige una imagen JPG, PNG o WebP.';
      return;
    }

    if ( f.size > MAX_ARCHIVO_BYTES ) {
      this.mensaje = 'La imagen pesa más de 15 MB.';
      return;
    }

    const lector = new FileReader();
    lector.onload = () => this.fn_cargarFuente( String( lector.result ) );
    lector.onerror = () => this.mensaje = 'No se pudo leer la imagen.';
    lector.readAsDataURL( f );

  }

  // ── Cámara ──

  async fn_abrirCamara() {

    this.mensaje = '';
    this.bAbriendoCamara = true;
    this.paso = 'CAMARA';

    // Espera a que exista el <video> del paso CAMARA.
    await new Promise( r => setTimeout( r ) );

    const video = this.videoRef?.nativeElement;

    if ( !video ) {
      this.bAbriendoCamara = false;
      return;
    }

    let oCam = await this.faceRecognitionServ.startCamera( video, this.deviceIdPreferido || undefined );

    // La cámara preferida ya no está: se usa la de default.
    if ( !oCam.ok && this.deviceIdPreferido ) {
      oCam = await this.faceRecognitionServ.startCamera( video );
    }

    this.bAbriendoCamara = false;

    if ( !oCam.ok ) {
      this.paso = 'ELEGIR';
      this.mensaje = `${ oCam.error || 'No se pudo acceder a la cámara.' } Puedes elegir una foto del equipo.`;
      return;
    }

    this.stream = oCam.stream || null;

  }

  fn_tomarFoto() {

    const video = this.videoRef?.nativeElement;

    if ( !video?.videoWidth ) {
      return;
    }

    const c = document.createElement( 'canvas' );
    c.width = video.videoWidth;
    c.height = video.videoHeight;

    const ctx = c.getContext( '2d' );

    if ( !ctx ) {
      return;
    }

    // Se guarda como se ve en pantalla (en espejo), que es como la persona
    // se reconoce.
    ctx.translate( c.width, 0 );
    ctx.scale( -1, 1 );
    ctx.drawImage( video, 0, 0 );

    this.fn_apagarCamara();
    this.fn_cargarFuente( c.toDataURL( 'image/jpeg', 0.92 ) );

  }

  private fn_apagarCamara() {
    this.faceRecognitionServ.stopCamera( this.stream );
    this.stream = null;
  }

  // ── Ajustar (recorte cuadrado) ──

  private fn_cargarFuente( src: string ) {

    const img = new Image();

    img.onload = () => {
      this.img = img;
      this.zoom = 1;
      this.desX = 0;
      this.desY = 0;
      this.paso = 'AJUSTAR';
      this.mensaje = '';
      this.fn_redibujar();
    };

    img.onerror = () => this.mensaje = 'No se pudo abrir la imagen.';
    img.src = src;

  }

  fn_redibujar() {
    if ( this.img ) {
      this.preview = this.fn_recortar( CALIDADES_JPG[0] );
    }
  }

  // Recorte cuadrado según zoom y encuadre, a LADO_FOTO px.
  private fn_recortar( calidad: number ): string {

    const img = this.img!;
    const base = Math.min( img.naturalWidth, img.naturalHeight );
    const lado = base / ( Number( this.zoom ) || 1 );
    const maxX = ( img.naturalWidth - lado ) / 2;
    const maxY = ( img.naturalHeight - lado ) / 2;
    const sx = maxX + ( Number( this.desX ) || 0 ) * maxX;
    const sy = maxY + ( Number( this.desY ) || 0 ) * maxY;

    const c = document.createElement( 'canvas' );
    c.width = LADO_FOTO;
    c.height = LADO_FOTO;

    const ctx = c.getContext( '2d' );

    if ( !ctx ) {
      return '';
    }

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage( img, sx, sy, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO );

    return c.toDataURL( 'image/jpeg', calidad );

  }

  fn_otra() {
    this.fn_apagarCamara();
    this.img = null;
    this.preview = '';
    this.mensaje = '';
    this.paso = 'ELEGIR';
  }

  fn_guardar() {

    if ( !this.img || this.bGuardando ) {
      return;
    }

    let imgFoto = '';

    for ( const calidad of CALIDADES_JPG ) {
      imgFoto = this.fn_recortar( calidad );
      if ( imgFoto.length <= MAX_FOTO_BYTES ) {
        break;
      }
    }

    if ( !imgFoto || imgFoto.length > MAX_FOTO_BYTES ) {
      this.mensaje = 'La foto sale demasiado pesada. Prueba con otra imagen.';
      return;
    }

    this.bGuardando = true;
    this.mensaje = '';

    this.faceReferenceServ.CSaveUserFoto( this.idUser, imgFoto )
      .subscribe({
        next: (resp: any) => {
          this.bGuardando = false;
          if ( resp.status === 0 ) {
            this.servicesGServ.showSnakbar( resp.message );
            this.fn_close( true );
          } else {
            this.mensaje = resp.message;
          }
        },
        error: (ex: any) => {
          this.bGuardando = false;
          this.mensaje = ex?.status === 401
            ? ( ex.error?.message || 'Tu sesión venció. Vuelve a iniciar sesión.' )
            : 'Problemas con el servicio';
        }
      });

  }

}
