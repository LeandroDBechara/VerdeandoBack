import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {CargarJuegoDto, CreateColaboradorDto, CreateUsuarioDto, GuardarJuegoDto, UpdateColaboradorDto, UpdateUsuarioDto} from './dto/create-usuario.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '@prisma/client';
import CustomError from 'src/common/utils/custom.error';
import { SupabaseService } from '../supabase/supabase.service';
import { RefreshableUser } from '../auth/strategies/jwt-refresh.strategy';
import { createTokens } from 'src/common/utils/encryption';

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly supabaseService: SupabaseService,
  ) {}

  async create(newUser: CreateUsuarioDto) {
    try {
      const userExists = await this.prisma.usuario.findUnique({
        where: { email: newUser.email },
      });
      if (userExists) {
        throw new Error('El email ya está en uso');
      }
      if(newUser.fechaDeNacimiento > new Date()) {
        throw new Error('La fecha de nacimiento no puede ser mayor a la fecha actual');
      }
      const user = await this.prisma.usuario.create({
        data: {
          nombre: newUser.nombre,
          apellido: newUser.apellido,
          fechaDeNacimiento: newUser.fechaDeNacimiento,
          email: newUser.email,
          password: newUser.password,
          rol: newUser.rol,
        },
      });
      return user;
    } catch (error) {
      throw new CustomError(error.message || 'Error al crear el usuario', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async serColaborador(createColaboradorDto: CreateColaboradorDto) {
    try {
      const usuario = await this.prisma.usuario.findUnique({
        where: { id: createColaboradorDto.usuarioId },
      });
      if (!usuario) {
        throw new Error('Usuario no encontrado');
      }
      if (usuario.rol == Role.COLABORADOR) {
        throw new Error('El usuario ya es un colaborador');
      }
      const colaborador = await this.prisma.colaborador.create({
        data: {
          cvu: createColaboradorDto.cvu,
          domicilioFiscal: createColaboradorDto.domicilioFiscal,
          cuitCuil: createColaboradorDto.cuitCuil,
          usuarioId: createColaboradorDto.usuarioId,
        },
        select: {
          id: true,
          cvu: true,
          domicilioFiscal: true,
          cuitCuil: true,
          usuarioId: true,
        },
      });
      
      if(usuario.rol != Role.ADMIN) {
      await this.prisma.usuario.update({
        where: { id: createColaboradorDto.usuarioId },
        data: {
          rol: Role.COLABORADOR,
        },
      });
      }
      //ver si enviar el colaborador o un mensaje
      return colaborador;
    } catch (error) {
      throw new CustomError(error.message || 'Error al crear el colaborador', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async updateColaborador(colaboradorId: string, updateColaboradorDto: UpdateColaboradorDto) {
    try {
      const existeColaborador = await this.prisma.colaborador.findUnique({
        where: { id: colaboradorId },
      });
      if (!existeColaborador) {
        throw new Error('Colaborador no encontrado');
      }

      const { cvu, domicilioFiscal, cuitCuil } = updateColaboradorDto;

      const colaborador = await this.prisma.colaborador.update({
        where: { id: colaboradorId },
        data: {
          cvu: cvu,
          domicilioFiscal: domicilioFiscal,
          cuitCuil: cuitCuil,
        },
        select: {
          id: true,
          cvu: true,
          domicilioFiscal: true,
          cuitCuil: true,
          usuarioId: true,
        },
      });
      return colaborador;
    } catch (error) {
      throw new CustomError(
        error.message || 'Error al actualizar el colaborador',
        error.status || HttpStatus.BAD_REQUEST,
      );
    }
  }

  async findAll() {
    try {
      const users = await this.prisma.usuario.findMany({
        where: {
          isDeleted: false,
        },
        include: {
          colaborador: {
            select: {
              id: true,
              cvu: true,
              domicilioFiscal: true,
              cuitCuil: true,
              usuarioId: true,
            },
          },
        },
      });
      if (!users) {
        throw new Error('Usuarios no encontrados');
      }
      return users;
    } catch (error) {
      throw new CustomError(error.message || 'Error al obtener los usuarios', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async findOne(id: string, requester: RefreshableUser) {
    try {
      const expMs = requester.exp ? requester.exp * 1000 : undefined;
      const isExpired = expMs !== undefined && Date.now() >= expMs;
      const isOwner = requester.userId === id;
      // Un token vencido solo sirve para renovar la sesión propia
      const isAdmin = requester.role === Role.ADMIN && !isExpired;
      if (!isOwner && !isAdmin) {
        throw new CustomError('No tienes permiso para ver este usuario', HttpStatus.FORBIDDEN);
      }
      const user = await this.prisma.usuario.findUnique({
        where: { id, isDeleted: false },
        include: { colaborador: true },
      });
      if (!user) {
        throw new Error('Usuario no encontrado');
      }
      // Renovar el token del propio usuario si venció o vence en menos de 5 minutos
      const isExpiring = expMs !== undefined && expMs - Date.now() < 5 * 60 * 1000;
      if (isOwner && isExpiring) {
        const payload = { id: user.id, email: user.email, role: user.rol };
        const { accessToken } = await createTokens(payload, this.jwtService);
        return { user, token: accessToken };
      }
      return { user };
    } catch (error) {
      throw new CustomError(error.message || 'Error al obtener el usuario', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  assertCanUpdate(id: string, updateUsuarioDto: UpdateUsuarioDto, requester: { userId: string; role: string }) {
    if (requester.role === Role.ADMIN) return;
    if (requester.userId !== id) {
      throw new CustomError('No tienes permiso para modificar este usuario', HttpStatus.FORBIDDEN);
    }
    if (updateUsuarioDto.rol !== undefined) {
      throw new CustomError('No tienes permiso para cambiar el rol', HttpStatus.FORBIDDEN);
    }
  }

  async update(id: string, updateUsuarioDto: UpdateUsuarioDto) {
    try {
      if (!id) {
        throw new Error('El id es requerido');
      }
      const userExists = await this.prisma.usuario.findUnique({
        where: { id },
      });
      if (!userExists) {
        throw new Error('El usuario no existe');
      }

      // Eliminar la foto de perfil anterior si existe y es de Supabase
      if (updateUsuarioDto.fotoPerfil && userExists && userExists.fotoPerfil) {
        const filePath = this.supabaseService.extractFilePathFromUrl(userExists.fotoPerfil, 'usuarios');
        if (filePath) {
          try {
            await this.supabaseService.deleteFile('usuarios', filePath);
          } catch (error) {
            // Si falla la eliminación, continuar con la actualización
            console.error('Error al eliminar foto anterior:', error);
          }
        }
      }

      const user = await this.prisma.usuario.update({
        where: { id },
        data: {
          ...updateUsuarioDto,
        },
      });

      return user;
    } catch (error) {
      // Si hay error y se subió una nueva foto, intentar eliminarla
      if (updateUsuarioDto.fotoPerfil) {
        const filePath = this.supabaseService.extractFilePathFromUrl(updateUsuarioDto.fotoPerfil, 'usuarios');
        if (filePath) {
          try {
            await this.supabaseService.deleteFile('usuarios', filePath);
          } catch (deleteError) {
            console.error('Error al eliminar foto en rollback:', deleteError);
          }
        }
      }
      throw new CustomError(error.message || 'Error al actualizar el usuario', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async remove(id: string) {
    try {
      if (!id) {
        throw new Error('El id es requerido');
      }
      const userExists = await this.prisma.usuario.findUnique({ where: { id: id } });
      if (!userExists) {
        throw new Error('Usuario no encontrado');
      }
      await this.prisma.usuario.update({ where: { id: id }, data: { isDeleted: true } });
      return { message: 'Usuario eliminado correctamente' };
    } catch (error) {
      throw new CustomError(error.message || 'Error al eliminar el usuario', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async guardarJuego(guardarJuegoDto: GuardarJuegoDto) {
    try {
      const { nombre, datosDeGuardado, usuarioId } = guardarJuegoDto;
      if (!nombre || !datosDeGuardado || !usuarioId) {
        throw new Error('El juego, nombre, datosDeGuardado y usuarioId son requeridos');
      }
      const usuario = await this.prisma.usuario.findUnique({ where: { id: usuarioId } });
      if (!usuario) {
        throw new Error('Usuario no encontrado');
      }
      const guardado = await this.prisma.guardado.findFirst({ where: { nombre, usuarioId } });
      if (guardado) {
        await this.prisma.guardado.update({ where: { id: guardado.id }, data: { datosDeGuardado } });
        return { message: 'Juego actualizado correctamente' };
      }
      else {
      await this.prisma.guardado.create({
          data: { nombre, datosDeGuardado, usuarioId },
        });
        return { message: 'Juego guardado correctamente' };
      }
    } catch (error) {
      throw new CustomError(error.message || 'Error al guardar el juego', error.status || HttpStatus.BAD_REQUEST);
    }
  }

  async cargarJuego(cargarJuegoDto: CargarJuegoDto) {
    try { 
      const { nombre, usuarioId } = cargarJuegoDto;
      if (!nombre || !usuarioId) {
        throw new Error('El id y el usuarioId son requeridos');
      }
      const guardado = await this.prisma.guardado.findFirst({ where: { nombre, usuarioId } });
      if (!guardado) {
        throw new Error('Guardado no encontrado');
      }
      return guardado.datosDeGuardado;
    } catch (error) {
      throw new CustomError(error.message || 'Error al cargar el juego', error.status || HttpStatus.BAD_REQUEST);
    }
  }
}
