"""Small typed Scratch block AST; all systems emit standard Scratch 3 blocks."""
from dataclasses import dataclass, field
import json

@dataclass
class Expr:
    opcode: str
    inputs: dict = field(default_factory=dict)
    fields: dict = field(default_factory=dict)

@dataclass
class Stmt(Expr):
    substacks: dict = field(default_factory=dict)
    mutation: dict | None = None

def V(name): return Expr('data_variable', fields={'VARIABLE': name})
def A(name): return Expr('argument_reporter_string_number', fields={'VALUE': name})
def I(name, index): return Expr('data_itemoflist', {'INDEX': index}, {'LIST': name})
def L(name): return Expr('data_lengthoflist', fields={'LIST': name})
def op(code, **inputs): return Expr(code, inputs)
def add(a,b): return op('operator_add', NUM1=a, NUM2=b)
def sub(a,b): return op('operator_subtract', NUM1=a, NUM2=b)
def mul(a,b): return op('operator_multiply', NUM1=a, NUM2=b)
def div(a,b): return op('operator_divide', NUM1=a, NUM2=b)
def mod(a,b): return op('operator_mod', NUM1=a, NUM2=b)
def lt(a,b): return op('operator_lt', OPERAND1=a, OPERAND2=b)
def gt(a,b): return op('operator_gt', OPERAND1=a, OPERAND2=b)
def eq(a,b): return op('operator_equals', OPERAND1=a, OPERAND2=b)
def and_(a,b): return op('operator_and', OPERAND1=a, OPERAND2=b)
def or_(a,b): return op('operator_or', OPERAND1=a, OPERAND2=b)
def not_(a): return op('operator_not', OPERAND=a)
def join(a,b): return op('operator_join', STRING1=a, STRING2=b)
def rand(a,b): return op('operator_random', FROM=a, TO=b)
def math(fn,a): return Expr('operator_mathop', {'NUM':a}, {'OPERATOR':fn})
def abs_(a): return math('abs',a)
def sqrt(a): return math('sqrt',a)
def floor(a): return math('floor',a)
def sin(a): return math('sin',a)
def cos(a): return math('cos',a)
def atan(a): return math('atan',a)
def round_(a): return op('operator_round', NUM=a)
def key(name): return Expr('sensing_keypressed', {'KEY_OPTION':Expr('sensing_keyoptions',fields={'KEY_OPTION':name})})
def mouse_x(): return Expr('sensing_mousex')
def mouse_y(): return Expr('sensing_mousey')
def mouse_down(): return Expr('sensing_mousedown')
def set_(name,value): return Stmt('data_setvariableto', {'VALUE':value}, {'VARIABLE':name})
def change(name,value): return Stmt('data_changevariableby', {'VALUE':value}, {'VARIABLE':name})
def append(name,value): return Stmt('data_addtolist', {'ITEM':value}, {'LIST':name})
def put(name,index,value): return Stmt('data_replaceitemoflist', {'INDEX':index,'ITEM':value}, {'LIST':name})
def clear(name): return Stmt('data_deletealloflist', fields={'LIST':name})
def delete(name,index): return Stmt('data_deleteoflist', {'INDEX':index}, {'LIST':name})
def if_(condition,yes,no=None):
    return Stmt('control_if_else' if no is not None else 'control_if', {'CONDITION':condition}, substacks={'SUBSTACK':yes,**({'SUBSTACK2':no} if no is not None else {})})
def repeat(n,body): return Stmt('control_repeat', {'TIMES':n}, substacks={'SUBSTACK':body})
def until(condition,body): return Stmt('control_repeat_until', {'CONDITION':condition}, substacks={'SUBSTACK':body})
def forever(body): return Stmt('control_forever', substacks={'SUBSTACK':body})
def wait(seconds): return Stmt('control_wait', {'DURATION':seconds})
def call(name,*args): return Stmt('procedures_call', {str(i):x for i,x in enumerate(args)}, fields={'PROC':name})
def command(code,**inputs): return Stmt(code,inputs)
def go(x,y): return command('motion_gotoxy',X=x,Y=y)
def direction(a): return command('motion_pointindirection',DIRECTION=a)
def size(n): return command('looks_setsizeto',SIZE=n)
def costume(name): return command('looks_switchcostumeto',COSTUME=name if isinstance(name,Expr) else Expr('looks_costume',fields={'COSTUME':name}))
def effect(name,value): return Stmt('looks_seteffectto',{'VALUE':value},{'EFFECT':name})
def pen_color(color): return command('pen_setPenColorToColor',COLOR=color)
def pen_size(n): return command('pen_setPenSizeTo',SIZE=n)
def stamp(): return command('pen_stamp')
def pen_down(): return command('pen_penDown')
def pen_up(): return command('pen_penUp')

class Builder:
    def __init__(self,variables,lists):
        self.blocks={}; self.count=0; self.variables=variables; self.lists=lists; self.procedures={}
    def ident(self):
        self.count+=1
        return f'b{self.count:06d}'
    def register(self,name,args=()): self.procedures[name]=list(args)
    def field(self,k,v):
        if k=='VARIABLE': return [v,self.variables[v]]
        if k=='LIST': return [v,self.lists[v]]
        return [v,None]
    def input(self,value,parent):
        if isinstance(value,Expr): return [2,self.expr(value,parent)]
        if isinstance(value,(float,int)): return [1,[4,str(value)]]
        return [1,[10,str(value)]]
    def expr(self,e,parent):
        b=self.ident()
        self.blocks[b]={'opcode':e.opcode,'next':None,'parent':parent,'inputs':{},'fields':{k:self.field(k,v) for k,v in e.fields.items()},'shadow':e.opcode in ('looks_costume','looks_backdrops','sensing_keyoptions'),'topLevel':False}
        self.blocks[b]['inputs']={k:self.input(v,b) for k,v in e.inputs.items()}
        return b
    def chain(self,body,parent):
        first=None; prev=None
        for s in body:
            if isinstance(s,list): raise TypeError('Nested statements must be flattened')
            b=self.ident(); first=first or b
            d={'opcode':s.opcode,'next':None,'parent':prev or parent,'inputs':{},'fields':{},'shadow':False,'topLevel':False}
            self.blocks[b]=d
            if prev: self.blocks[prev]['next']=b
            if s.opcode=='procedures_call':
                name=s.fields['PROC']; args=self.procedures[name]; ids=[f'arg:{name}:{a}' for a in args]
                if len(args)!=len(s.inputs): raise ValueError(f'Argument count {name}')
                d['inputs']={ids[i]:self.input(s.inputs[str(i)],b) for i in range(len(args))}
                d['mutation']={'tagName':'mutation','children':[],'proccode':name+' %s'*len(args),'argumentids':json.dumps(ids),'warp':'true'}
            else:
                d['fields']={k:self.field(k,v) for k,v in s.fields.items()}
                d['inputs']={k:self.input(v,b) for k,v in s.inputs.items()}
                for k,v in s.substacks.items():
                    child=self.chain(v,b)
                    if child: d['inputs'][k]=[2,child]
            prev=b
        return first
    def procedure(self,name,args,body,warp=True):
        if self.procedures.get(name)!=list(args): raise ValueError(f'Unregistered {name}')
        d=self.ident(); p=self.ident(); ids=[f'arg:{name}:{a}' for a in args]
        self.blocks[d]={'opcode':'procedures_definition','next':None,'parent':None,'inputs':{'custom_block':[1,p]},'fields':{},'shadow':False,'topLevel':True,'x':40+(self.count%5)*280,'y':40+self.count*2}
        self.blocks[p]={'opcode':'procedures_prototype','next':None,'parent':d,'inputs':{},'fields':{},'shadow':True,'topLevel':False,'mutation':{'tagName':'mutation','children':[],'proccode':name+' %s'*len(args),'argumentids':json.dumps(ids),'argumentnames':json.dumps(args),'argumentdefaults':json.dumps(['']*len(args)),'warp':str(warp).lower()}}
        for a,aid in zip(args,ids):
            r=self.expr(A(a),p);self.blocks[r]['shadow']=True;self.blocks[p]['inputs'][aid]=[1,r]
        self.blocks[d]['next']=self.chain(body,d)
    def script(self,hat,body,fields=None):
        h=self.ident();self.blocks[h]={'opcode':hat,'next':None,'parent':None,'inputs':{},'fields':{k:self.field(k,v) for k,v in (fields or {}).items()},'shadow':False,'topLevel':True,'x':0,'y':0};self.blocks[h]['next']=self.chain(body,h)
