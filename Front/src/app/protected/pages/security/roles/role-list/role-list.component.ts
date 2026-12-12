import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { RolesService } from 'src/app/protected/services/roles.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { ActionsconfComponent } from '../../mdl/actionsconf/actionsconf.component';
import { MenupermisosComponent } from '../../mdl/menupermisos/menupermisos.component';
import { RoleComponent } from '../role/role.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';

@Component({
  selector: 'app-role-list',
  templateUrl: './role-list.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', './role-list.component.css']
})
export class RoleListComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'roleList' );

  
  private _appMain: string = environment.appMain;

  title = 'Lista de puestos';
  bShowSpinner: boolean = false;
  catlist: any[] = [];
  
  //-------------------------------
  // VARIABLES PARA LA PAGINACIÓN
  iRows: number = 0;
  pagination: Pagination = {
    search:'',
    length: 10,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }
  //-------------------------------

  constructor(
    private servicesGServ: ServicesGService
    , private rolesServ: RolesService
    , private authService: AuthService
    , private pageTitleServ: PageTitleService
    ) { }

    ngOnInit(): void {
      this.authService.checkSession();
      this.pageTitleServ.set('admin_panel_settings', 'Puestos', 'Catálogo de puestos, su tipo y sus permisos');

      this.fn_getRolesListWithPage();
    }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
    }

    edit( id: number ){

      this.servicesGServ.showModalWithParams( RoleComponent, { idRol: id }, '520px')
      .afterClosed().subscribe({
        next: ( huboCambios: any ) =>{
          if( huboCambios ){
            this.fn_getRolesListWithPage();
          }
        }
      });

    }

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getRolesListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getRolesListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    showMenusPermisos( id: number, name: string ){

      var oData: any = {
        relationType: 'R',
        idRelation: id,
        description: 'Permisos del puesto: ' + name
      }

      this.servicesGServ.showModalWithParams( MenupermisosComponent, oData, '1400px')
      .afterClosed().subscribe({
        next: ( resp: any ) =>{
  
          //this.fn_getCustomersListWithPage();
          
        }
      });
    }

  

  // Los botones de permisos piden la acción correspondiente (analisis/056).
  hasPermissionAction( action: string ): boolean {
    return this.authService.hasPermissionAction( action );
  }

  fn_getRolesListWithPage() {

    this.bShowSpinner = true;
    this.rolesServ.CGetRolesListWithPage( this.pagination )
    .subscribe({
      next: (resp: ResponseGet) => {
        this.catlist = resp.data.rows;
        this.pagination.length = resp.data.count;
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex.error.errors[0].msg )
        this.servicesGServ.showSnakbar( ex.error.errors[0].msg );
        this.bShowSpinner = false;
      }
    })
  }

  // fn_deleteUser( idUser: number ){

  //   this.servicesGServ.showDialog('¿Estás seguro?'
  //                                     , 'Está a punto de deshabilitar el rol'
  //                                     , '¿Desea continuar?'
  //                                     , 'Si', 'No')
  //   .afterClosed().subscribe({
  //     next: ( resp ) =>{
  //       if(resp){
  //         this.bShowSpinner = true;
  //         this.usersServ.CDisabledUser( idUser )
  //         .subscribe({
  //           next: (resp: ResponseDB_CRUD) => {
  //             this.fn_getUsersListWithPage();
  //             this.servicesGServ.showAlertIA( resp );
  //             this.bShowSpinner = false;
  //           },
  //           error: (ex: HttpErrorResponse) => {
  //             console.log( ex )
  //             this.servicesGServ.showSnakbar( ex.error.data );
  //             this.bShowSpinner = false;
  //           }
      
  //         })
  //       }
  //     }
  //   });
  // }

  showActionsConf( id: number, name: string ){

    var oData: any = {
      relationType: 'R',
      idRelation: id,
      description: 'Permisos del puesto: ' + name
    }

    this.servicesGServ.showModalWithParams( ActionsconfComponent, oData, '1400px')
    .afterClosed().subscribe({
      next: ( resp: any ) =>{

        //this.fn_getCustomersListWithPage();
        
      }
    });
  }

}
